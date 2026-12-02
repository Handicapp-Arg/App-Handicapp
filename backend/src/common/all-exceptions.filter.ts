import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/node';
import type { Request, Response } from 'express';

/**
 * Filtro global: convierte cualquier excepción a JSON consistente, registra logs
 * y reporta a Sentry los 5xx con request_id correlacionado.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exception');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();

    const isHttp = exception instanceof HttpException;
    const pg = isHttp ? null : this.pgError(exception);
    const status = isHttp
      ? exception.getStatus()
      : pg?.status ?? HttpStatus.INTERNAL_SERVER_ERROR;
    const payload = isHttp ? exception.getResponse() : null;

    // Un 500 nunca muestra el error interno (SQL, stack, nombres de tablas) al
    // cliente: va al log y a Sentry, y el usuario recibe un mensaje genérico.
    const detalle = this.extractMessage(payload, exception);
    const message = isHttp ? detalle : pg?.message ?? 'Ocurrió un error inesperado. Probá de nuevo.';
    const code = this.extractCode(payload, status);

    if (status >= 500) {
      this.logger.error(
        `${req.method} ${req.url} → ${status} ${detalle}`,
        exception instanceof Error ? exception.stack : undefined,
      );
      Sentry.withScope((scope) => {
        scope.setTag('path', req.url);
        scope.setTag('method', req.method);
        scope.setContext('request', {
          query: req.query,
          headers: this.redactHeaders(req.headers),
        });
        Sentry.captureException(exception);
      });
    } else if (status >= 400) {
      this.logger.warn(`${req.method} ${req.url} → ${status} ${message}`);
    }

    res.status(status).json({
      statusCode: status,
      code,
      message,
      timestamp: new Date().toISOString(),
      path: req.url,
    });
  }

  /** Errores de Postgres que son culpa del pedido, no del servidor. */
  private pgError(exception: unknown): { status: number; message: string } | null {
    const code = (exception as { driverError?: { code?: string }; code?: string })?.driverError?.code
      ?? (exception as { code?: string })?.code;
    switch (code) {
      case '22P02': // invalid_text_representation: un id que no es UUID, un número mal escrito
      case '22007': // invalid_datetime_format
      case '22008': // datetime_field_overflow
        return { status: HttpStatus.BAD_REQUEST, message: 'Algún dato del pedido tiene un formato inválido' };
      case '23505': // unique_violation
        return { status: HttpStatus.CONFLICT, message: 'Ya existe un registro con esos datos' };
      case '23503': // foreign_key_violation
        return { status: HttpStatus.BAD_REQUEST, message: 'El pedido hace referencia a algo que no existe' };
      default:
        return null;
    }
  }

  private extractMessage(payload: unknown, exception: unknown): string {
    if (payload && typeof payload === 'object' && 'message' in payload) {
      const m = (payload as { message: unknown }).message;
      if (Array.isArray(m)) return m.join('; ');
      if (typeof m === 'string') return m;
    }
    if (typeof payload === 'string') return payload;
    if (exception instanceof Error) return exception.message;
    return 'Error interno';
  }

  private extractCode(payload: unknown, status: number): string {
    if (payload && typeof payload === 'object' && 'error' in payload) {
      const e = (payload as { error: unknown }).error;
      if (typeof e === 'string') return e;
    }
    return HttpStatus[status] ?? 'UNKNOWN';
  }

  private redactHeaders(headers: Record<string, unknown>): Record<string, unknown> {
    const clone = { ...headers };
    delete clone.authorization;
    delete clone.cookie;
    return clone;
  }
}
