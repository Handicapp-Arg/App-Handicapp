import {
  BadRequestException, HttpException, HttpStatus, Inject, Injectable, Logger,
  PayloadTooLargeException, ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { IaUso } from './ia-uso.entity';
import { PROVEEDOR_IA, ProveedorIaError, type ImagenParaLeer, type ProveedorVision } from './proveedor-ia';
import { ProveedorAnthropic } from './proveedor-anthropic';
import { ProveedorOpenAI } from './proveedor-openai';
import {
  ESQUEMA_LECTURA, INSTRUCCIONES_LECTURA, PEDIDO_LECTURA,
  LecturaInvalidaError, interpretarLectura, type LecturaInterpretada,
} from './lectura-libreta';
import { hoyISO } from '../medical/health-status';

/** Fotos por día y por usuario, salvo `IA_LIMITE_DIARIO`. */
export const LIMITE_DIARIO_POR_DEFECTO = 20;
/** Lo máximo que acepta el proveedor por imagen es ~5 MB en base64: 3,5 MB de archivo. */
export const BYTES_MAX_IMAGEN = 3_500_000;

const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp'] as const;

/**
 * Elige el proveedor según las variables de entorno. Sin clave: null (la
 * función queda apagada y la UI la esconde).
 *  - `IA_PROVEEDOR=anthropic|openai|ninguno` (si falta: anthropic si hay su
 *    clave, si no openai si hay la suya).
 *  - `ANTHROPIC_API_KEY` / `OPENAI_API_KEY`.
 *  - `IA_MODELO`: cambia el modelo del proveedor elegido.
 */
export function proveedorDesdeEntorno(env: NodeJS.ProcessEnv = process.env): ProveedorVision | null {
  const elegido = (env.IA_PROVEEDOR ?? '').trim().toLowerCase();
  const anthropic = env.ANTHROPIC_API_KEY?.trim();
  const openai = env.OPENAI_API_KEY?.trim();
  const modelo = env.IA_MODELO?.trim() || undefined;
  if (elegido === 'ninguno' || elegido === 'off') return null;
  if (elegido === 'openai') return openai ? new ProveedorOpenAI(openai, modelo) : null;
  if (elegido === 'anthropic') return anthropic ? new ProveedorAnthropic(anthropic, modelo) : null;
  if (anthropic) return new ProveedorAnthropic(anthropic, modelo);
  if (openai) return new ProveedorOpenAI(openai, modelo);
  return null;
}

export function limiteDiario(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number.parseInt(env.IA_LIMITE_DIARIO ?? '', 10);
  return Number.isFinite(n) && n > 0 ? n : LIMITE_DIARIO_POR_DEFECTO;
}

/** Medianoche de hoy en Argentina (UTC-3, sin horario de verano). */
export function inicioDelDia(hoy: string = hoyISO()): Date {
  return new Date(`${hoy}T00:00:00-03:00`);
}

export interface ArchivoImagen {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

export interface EstadoIa {
  disponible: boolean;
  limite_diario?: number;
  restantes_hoy?: number;
}

@Injectable()
export class IaService {
  private readonly logger = new Logger(IaService.name);
  private readonly limite = limiteDiario();

  constructor(
    @InjectRepository(IaUso) private readonly usos: Repository<IaUso>,
    @Inject(PROVEEDOR_IA) private readonly proveedor: ProveedorVision | null,
  ) {}

  get disponible(): boolean {
    return this.proveedor != null;
  }

  async estado(userId: string): Promise<EstadoIa> {
    if (!this.proveedor) return { disponible: false };
    return { disponible: true, limite_diario: this.limite, restantes_hoy: await this.restantes(userId) };
  }

  async restantes(userId: string): Promise<number> {
    const usadas = await this.usos.count({
      where: { user_id: userId, created_at: MoreThanOrEqual(inicioDelDia()) },
    });
    return Math.max(0, this.limite - usadas);
  }

  /**
   * Lee una foto de la libreta. Cuenta para el límite diario aunque falle
   * (el proveedor cobra igual). No loguea la imagen ni lo leído.
   */
  async leerLibreta(
    userId: string,
    horseId: string,
    archivo: ArchivoImagen | undefined,
  ): Promise<LecturaInterpretada & { restantes_hoy: number }> {
    const proveedor = this.proveedor;
    if (!proveedor) throw new ServiceUnavailableException('La lectura de fotos no está disponible.');
    const imagen = this.imagenValida(archivo);

    const restantes = await this.restantes(userId);
    if (restantes <= 0) {
      throw new HttpException(
        `Llegaste al límite de ${this.limite} fotos por día. Mañana podés seguir, o cargalo a mano.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const uso = await this.usos.save(this.usos.create({
      user_id: userId, horse_id: horseId, funcion: 'libreta_foto', proveedor: proveedor.nombre, ok: false,
    }));

    try {
      const crudo = await proveedor.leerJson({
        instrucciones: INSTRUCCIONES_LECTURA,
        pedido: PEDIDO_LECTURA,
        esquema: ESQUEMA_LECTURA as unknown as Record<string, unknown>,
        imagen,
      });
      const lectura = interpretarLectura(crudo);
      await this.usos.update(uso.id, { ok: true });
      return { ...lectura, restantes_hoy: restantes - 1 };
    } catch (err) {
      if (err instanceof ProveedorIaError || err instanceof LecturaInvalidaError) {
        // Solo el motivo técnico: nunca la imagen ni la respuesta.
        this.logger.warn(`Lectura de libreta (${proveedor.nombre}) falló: ${err.message}`);
        throw new ServiceUnavailableException('No pudimos leer la foto ahora. Probá de nuevo o cargalo a mano.');
      }
      throw err;
    }
  }

  private imagenValida(archivo: ArchivoImagen | undefined): ImagenParaLeer {
    if (!archivo?.buffer?.length) throw new BadRequestException('Falta la foto.');
    const mediaType = archivo.mimetype.toLowerCase().replace('image/jpg', 'image/jpeg');
    if (!(TIPOS_IMAGEN as readonly string[]).includes(mediaType)) {
      throw new BadRequestException('La foto tiene que ser JPG, PNG o WEBP.');
    }
    if (archivo.size > BYTES_MAX_IMAGEN || archivo.buffer.length > BYTES_MAX_IMAGEN) {
      throw new PayloadTooLargeException('La foto pesa demasiado. Sacala de nuevo un poco más lejos.');
    }
    return { base64: archivo.buffer.toString('base64'), mediaType: mediaType as ImagenParaLeer['mediaType'] };
  }
}
