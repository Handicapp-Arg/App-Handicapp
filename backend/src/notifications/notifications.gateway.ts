import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { Notification } from './notification.entity';
import { User } from '../auth/user.entity';
import { PushService } from '../push/push.service';
import { tokenVigente } from '../auth/token-vigente';

@WebSocketGateway({
  cors: {
    // FRONTEND_URL puede traer varios orígenes separados por coma (igual que
    // el CORS de la API): como string único no coincidía con ninguno.
    origin: (process.env.FRONTEND_URL || 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
  },
  namespace: '/notifications',
})
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private userSockets = new Map<string, Set<string>>();

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(User) private readonly userRepo: Repository<User>,
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    private readonly pushService: PushService,
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    try {
      const token =
        client.handshake.auth?.token ||
        client.handshake.headers?.authorization?.replace('Bearer ', '');

      if (!token) {
        client.disconnect();
        return;
      }

      // Sin secreto de repuesto: si JWT_SECRET faltara, un default conocido
      // permitiría firmar tokens a cualquiera. Lo valida el JwtModule.
      const payload = this.jwtService.verify<{ sub: string; iat?: number }>(token, {
        algorithms: ['HS256'],
      });

      // Misma revocación que la API REST (cambio de contraseña, cuenta borrada).
      const user = await this.userRepo.findOne({
        where: { id: payload.sub },
        select: ['id', 'tokens_valid_after'],
      });
      if (!user || !tokenVigente(payload.iat, user.tokens_valid_after)) {
        client.disconnect();
        return;
      }

      const userId = payload.sub;
      client.data.userId = userId;
      client.join(`user:${userId}`);

      if (!this.userSockets.has(userId)) {
        this.userSockets.set(userId, new Set());
      }
      this.userSockets.get(userId)!.add(client.id);
    } catch {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket): void {
    const userId = client.data.userId;
    if (userId && this.userSockets.has(userId)) {
      this.userSockets.get(userId)!.delete(client.id);
      if (this.userSockets.get(userId)!.size === 0) {
        this.userSockets.delete(userId);
      }
    }
  }

  // Envía WebSocket en tiempo real + push si el usuario no está conectado.
  // `push: false` avisa solo en vivo (lo usan los avisos de tema cuando ya
  // salió un push por ese tema hace poco).
  async sendToUser(
    userId: string,
    notification: Notification,
    opts: { push?: boolean } = {},
  ): Promise<void> {
    this.server?.to(`user:${userId}`).emit('notification', notification);
    if (opts.push === false) return;

    // Si el usuario no tiene ningún socket activo, enviar push
    const isOnline = (this.userSockets.get(userId)?.size ?? 0) > 0;
    if (!isOnline) {
      const user = await this.userRepo.findOne({ where: { id: userId }, select: ['push_token'] });
      if (user?.push_token) {
        // El globito del ícono lleva el total sin leer, no un contador propio:
        // así queda igual que el badge de la campana dentro de la app.
        const sinLeer = await this.notificationRepo.count({
          where: { recipient_id: userId, read: false },
        });

        await this.pushService.sendToTokens(
          [user.push_token],
          notification.title,
          notification.message,
          { notificationId: notification.id },
          sinLeer,
        ).catch(() => {});
      }
    }
  }
}
