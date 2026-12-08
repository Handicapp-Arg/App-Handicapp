import {
  Injectable, NotFoundException, ForbiddenException, BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { Organization } from './organization.entity';
import { OrganizationMember, OrgMemberRole } from './organization-member.entity';
import { OrganizationInvitation } from './organization-invitation.entity';
import { OrganizationJoinRequest } from './organization-join-request.entity';
import { User } from '../auth/user.entity';
import { Horse } from '../horses/horse.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationType } from '../notifications/notification.entity';
import { EmailService } from '../email/email.service';
import { AuditoriaService } from '../auditoria/auditoria.service';

export interface JoinRequestResponse {
  id: string;
  organization_id: string;
  message: string | null;
  status: string;
  created_at: Date;
  requester: { id: string; name: string; email: string; role: string };
}

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectRepository(Organization)
    private readonly orgRepo: Repository<Organization>,
    @InjectRepository(OrganizationMember)
    private readonly memberRepo: Repository<OrganizationMember>,
    @InjectRepository(OrganizationInvitation)
    private readonly inviteRepo: Repository<OrganizationInvitation>,
    @InjectRepository(OrganizationJoinRequest)
    private readonly joinRequestRepo: Repository<OrganizationJoinRequest>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(Horse)
    private readonly horseRepo: Repository<Horse>,
    private readonly notificationsService: NotificationsService,
    private readonly gateway: NotificationsGateway,
    private readonly emailService: EmailService,
    private readonly auditoria: AuditoriaService,
  ) {}

  // ─── Resolver organización del usuario actual ───
  async getMyOrganizations(user: User): Promise<Organization[]> {
    const memberships = await this.memberRepo.find({
      where: { user_id: user.id },
      relations: ['organization'],
    });
    const orgs = memberships.map((m) => m.organization).filter(Boolean);
    // El dueño siempre ve su organización, aunque le falte la fila de miembro.
    const propias = await this.orgRepo.find({ where: { owner_id: user.id } });
    for (const o of propias) if (!orgs.some((x) => x.id === o.id)) orgs.push(o);
    return orgs;
  }

  async getOrgById(id: string, user: User): Promise<Organization & { members: OrganizationMember[]; horse_count: number }> {
    const org = await this.orgRepo.findOne({ where: { id } });
    if (!org) throw new NotFoundException('Organización no encontrada');
    await this.assertMembership(id, user.id);

    const members = await this.memberRepo.find({
      where: { organization_id: id },
      relations: ['user'],
      order: { joined_at: 'ASC' },
    });

    const horse_count = await this.horseRepo.count({ where: { organization_id: id } });

    return { ...org, members, horse_count };
  }

  /**
   * El guard ya verificó que quien llama es admin de la organización. El
   * RENSPA vale para todos los caballos sin uno propio: el cambio queda en la
   * auditoría.
   */
  async updateOrganization(id: string, dto: { renspa?: string | null; org_type?: 'caballeriza' | 'haras' }, user: User): Promise<Organization> {
    const org = await this.orgRepo.findOne({ where: { id } });
    if (!org) throw new NotFoundException('Organización no encontrada');
    const antes = org.renspa ?? null;
    if (dto.renspa !== undefined) org.renspa = dto.renspa || null;
    // Pasar a haras (o volver) no borra nada: los datos reproductivos quedan
    // y vuelven a verse si se vuelve a marcar como haras.
    if (dto.org_type !== undefined) org.org_type = dto.org_type;
    const saved = await this.orgRepo.save(org);
    if ((saved.renspa ?? null) !== antes) {
      await this.auditoria.registrar(user, {
        entidad: 'caballeriza',
        accion: 'renspa',
        entidadId: id,
        organizationId: id,
        cambios: { renspa: { antes, despues: saved.renspa ?? null } },
      });
    }
    return saved;
  }


  // ─── Miembros ───
  async assertMembership(orgId: string, userId: string): Promise<OrganizationMember> {
    const member = await this.memberRepo.findOne({
      where: { organization_id: orgId, user_id: userId },
    });
    if (!member) throw new ForbiddenException('No sos miembro de esta organización');
    return member;
  }

  async assertAdmin(orgId: string, userId: string): Promise<void> {
    const member = await this.assertMembership(orgId, userId);
    if (member.role_in_org !== 'admin') {
      throw new ForbiddenException('Solo los administradores pueden hacer esta acción');
    }
  }

  async removeMember(orgId: string, memberId: string, user: User): Promise<void> {
    await this.assertAdmin(orgId, user.id);
    const target = await this.memberRepo.findOne({ where: { id: memberId } });
    if (!target) throw new NotFoundException('Miembro no encontrado');
    if (target.organization_id !== orgId) throw new BadRequestException('Miembro no pertenece a esta organización');

    const org = await this.orgRepo.findOne({ where: { id: orgId } });
    if (org && target.user_id === org.owner_id) {
      throw new ForbiddenException('No se puede expulsar al dueño de la organización');
    }

    await this.memberRepo.remove(target);
  }

  async changeMemberRole(
    orgId: string, memberId: string, newRole: OrgMemberRole, user: User,
  ): Promise<OrganizationMember> {
    await this.assertAdmin(orgId, user.id);
    const target = await this.memberRepo.findOne({ where: { id: memberId } });
    if (!target) throw new NotFoundException('Miembro no encontrado');
    // El miembro tiene que ser de ESTA organización: antes el admin de una
    // caballeriza podía cambiarle el rol a cualquier membresía de otra (por
    // ejemplo, hacerse admin de una caballeriza ajena donde era jinete).
    if (target.organization_id !== orgId) {
      throw new NotFoundException('Miembro no encontrado');
    }
    const org = await this.orgRepo.findOne({ where: { id: orgId } });
    if (org && target.user_id === org.owner_id && newRole !== 'admin') {
      throw new ForbiddenException('No se puede cambiar el rol del dueño de la organización');
    }
    target.role_in_org = newRole;
    return this.memberRepo.save(target);
  }

  // ─── Invitaciones ───
  async createInvitation(
    orgId: string,
    dto: { email: string; role_in_org: OrgMemberRole },
    user: User,
  ): Promise<OrganizationInvitation> {
    await this.assertAdmin(orgId, user.id);
    const email = dto.email.toLowerCase().trim();

    // Si ya existe un user con ese email y ya es miembro, error
    const existingUser = await this.userRepo.findOne({ where: { email } });
    if (existingUser) {
      const isMember = await this.memberRepo.findOne({
        where: { organization_id: orgId, user_id: existingUser.id },
      });
      if (isMember) throw new BadRequestException('Este usuario ya es miembro de la organización');
    }

    // Si ya existe invitación pendiente, devolverla en lugar de crear duplicada
    const existing = await this.inviteRepo.findOne({
      where: { organization_id: orgId, email, status: 'pending' },
    });
    if (existing) return existing;

    const token = randomBytes(24).toString('hex');
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 días

    const invitation = await this.inviteRepo.save(
      this.inviteRepo.create({
        organization_id: orgId,
        email,
        role_in_org: dto.role_in_org,
        token,
        status: 'pending',
        expires_at: expires,
        invited_by: user.id,
      }),
    );

    // Enviar email de invitación (no romper el flujo si falla)
    try {
      const org = await this.orgRepo.findOne({ where: { id: orgId } });
      const frontendBase = (process.env.FRONTEND_URL || 'http://localhost:3000')
        .split(',')[0]
        .trim() || 'http://localhost:3000';
      const link = `${frontendBase}/invitacion/${token}`;
      await this.emailService.sendOrganizationInvitation({
        to: email,
        orgName: org?.name ?? 'HandicApp',
        inviterName: user.name,
        link,
        role: dto.role_in_org,
      });
    } catch {
      // el email es best-effort; la invitación ya quedó creada
    }

    // Si el invitado ya tiene cuenta, además del email le dejamos el aviso
    // in-app. ref_id lleva el token porque es lo que consume
    // POST /organizations/:token/accept: la fila puede aceptar de un toque.
    if (existingUser) {
      try {
        const org = await this.orgRepo.findOne({ where: { id: orgId } });
        const notif = await this.notificationsService.create({
          type: NotificationType.INVITATION_RECEIVED,
          title: 'Te invitaron a una caballeriza',
          message: `${user.name} te invitó a unirte a ${org?.name ?? 'su organización'}.`,
          recipient_id: existingUser.id,
          actor_id: user.id,
          ref_id: token,
        });
        await this.gateway.sendToUser(existingUser.id, notif);
      } catch {
        // el aviso es best-effort; la invitación ya quedó creada
      }
    }

    return invitation;
  }

  async getInvitationByToken(token: string): Promise<{
    invitation: OrganizationInvitation;
    organization: Organization;
    inviter: { name: string };
  }> {
    const inv = await this.inviteRepo.findOne({
      where: { token },
      relations: ['organization', 'inviter'],
    });
    if (!inv) throw new NotFoundException('Invitación no encontrada');
    if (inv.status !== 'pending') throw new BadRequestException(`La invitación ya fue ${inv.status === 'accepted' ? 'aceptada' : 'cancelada'}`);
    if (inv.expires_at < new Date()) {
      await this.inviteRepo.update(inv.id, { status: 'expired' });
      throw new BadRequestException('La invitación expiró');
    }
    return {
      invitation: inv,
      organization: inv.organization,
      inviter: { name: inv.inviter?.name ?? 'Alguien' },
    };
  }

  async acceptInvitation(token: string, user: User): Promise<OrganizationMember> {
    const { invitation } = await this.getInvitationByToken(token);

    if (invitation.email !== user.email.toLowerCase()) {
      throw new ForbiddenException('Esta invitación es para otra cuenta');
    }

    // Si ya es miembro (race condition), devolver el existente
    const existing = await this.memberRepo.findOne({
      where: { organization_id: invitation.organization_id, user_id: user.id },
    });
    if (existing) {
      await this.inviteRepo.update(invitation.id, { status: 'accepted', accepted_at: new Date() });
      return existing;
    }

    const member = await this.memberRepo.save(
      this.memberRepo.create({
        organization_id: invitation.organization_id,
        user_id: user.id,
        role_in_org: invitation.role_in_org,
      }),
    );

    await this.inviteRepo.update(invitation.id, { status: 'accepted', accepted_at: new Date() });

    // Notificar al admin que invitó
    if (invitation.invited_by) {
      const notif = await this.notificationsService.create({
        type: NotificationType.INVITATION_ACCEPTED,
        title: 'Invitación aceptada',
        message: `${user.name} se unió a tu organización.`,
        recipient_id: invitation.invited_by,
        actor_id: user.id,
        ref_id: invitation.id,
      });
      await this.gateway.sendToUser(invitation.invited_by, notif);
    }

    return member;
  }

  async cancelInvitation(orgId: string, invitationId: string, user: User): Promise<void> {
    await this.assertAdmin(orgId, user.id);
    const inv = await this.inviteRepo.findOne({ where: { id: invitationId } });
    if (!inv) throw new NotFoundException('Invitación no encontrada');
    if (inv.organization_id !== orgId) throw new BadRequestException('Invitación no pertenece a esta organización');
    await this.inviteRepo.update(invitationId, { status: 'rejected' });
  }

  async listInvitations(orgId: string, user: User): Promise<OrganizationInvitation[]> {
    const member = await this.assertMembership(orgId, user.id);
    const invitations = await this.inviteRepo.find({
      where: { organization_id: orgId, status: 'pending' },
      order: { created_at: 'DESC' },
    });
    // El token es la llave para registrarse con esa invitación: solo lo ven los
    // admins (que la pueden reenviar). El resto ve quién está invitado.
    if (member.role_in_org !== 'admin') {
      for (const inv of invitations) (inv as Partial<OrganizationInvitation>).token = undefined;
    }
    return invitations;
  }

  // ─── Solicitudes de ingreso (join requests) ───

  private toJoinRequestResponse(req: OrganizationJoinRequest): JoinRequestResponse {
    return {
      id: req.id,
      organization_id: req.organization_id,
      message: req.message ?? null,
      status: req.status,
      created_at: req.created_at,
      requester: {
        id: req.requester?.id,
        name: req.requester?.name,
        email: req.requester?.email,
        role: req.requester?.role,
      },
    };
  }

  async requestJoin(joinCode: string, user: User): Promise<JoinRequestResponse> {
    const code = (joinCode ?? '').trim().toUpperCase();
    if (!code) throw new BadRequestException('Falta el código de la caballeriza');

    const org = await this.orgRepo.findOne({ where: { join_code: code } });
    if (!org) throw new NotFoundException('No se encontró ninguna caballeriza con ese código');

    // Ya es miembro
    const member = await this.memberRepo.findOne({
      where: { organization_id: org.id, user_id: user.id },
    });
    if (member) throw new BadRequestException('Ya sos miembro de esta caballeriza');

    // Solicitud pendiente duplicada
    const pending = await this.joinRequestRepo.findOne({
      where: { organization_id: org.id, requester_id: user.id, status: 'pending' },
    });
    if (pending) throw new BadRequestException('Ya tenés una solicitud pendiente para esta caballeriza');

    const saved = await this.joinRequestRepo.save(
      this.joinRequestRepo.create({
        organization_id: org.id,
        requester_id: user.id,
        message: null,
        status: 'pending',
      }),
    );

    // Notificar al dueño de la organización
    const notif = await this.notificationsService.create({
      type: NotificationType.JOIN_REQUEST,
      title: 'Nueva solicitud de ingreso',
      message: `${user.name} quiere unirse a ${org.name}.`,
      recipient_id: org.owner_id,
      actor_id: user.id,
      // Id de la solicitud de unión: la fila puede aprobar/rechazar de un toque.
      ref_id: saved.id,
    });
    await this.gateway.sendToUser(org.owner_id, notif);

    const full = await this.joinRequestRepo.findOne({ where: { id: saved.id } });
    return this.toJoinRequestResponse(full ?? saved);
  }

  async listJoinRequests(orgId: string, user: User): Promise<JoinRequestResponse[]> {
    await this.assertAdmin(orgId, user.id);
    const requests = await this.joinRequestRepo.find({
      where: { organization_id: orgId, status: 'pending' },
      order: { created_at: 'DESC' },
    });
    return requests.map((r) => this.toJoinRequestResponse(r));
  }

  async approveJoinRequest(
    id: string,
    roleInOrg: OrgMemberRole,
    user: User,
  ): Promise<JoinRequestResponse> {
    const request = await this.joinRequestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Solicitud no encontrada');
    await this.assertAdmin(request.organization_id, user.id);
    if (request.status !== 'pending') {
      throw new BadRequestException('La solicitud ya fue procesada');
    }

    // Crear membresía (o reutilizar si ya existe por race condition)
    const existing = await this.memberRepo.findOne({
      where: { organization_id: request.organization_id, user_id: request.requester_id },
    });
    if (!existing) {
      await this.memberRepo.save(
        this.memberRepo.create({
          organization_id: request.organization_id,
          user_id: request.requester_id,
          role_in_org: roleInOrg,
        }),
      );
    }

    request.status = 'accepted';
    await this.joinRequestRepo.save(request);

    const org = await this.orgRepo.findOne({ where: { id: request.organization_id } });
    const notif = await this.notificationsService.create({
      type: NotificationType.JOIN_APPROVED,
      title: 'Solicitud aceptada',
      message: `Fuiste aceptado en ${org?.name ?? 'la caballeriza'}.`,
      recipient_id: request.requester_id,
      actor_id: user.id,
      ref_id: request.id,
    });
    await this.gateway.sendToUser(request.requester_id, notif);

    return this.toJoinRequestResponse(request);
  }

  async rejectJoinRequest(id: string, user: User): Promise<JoinRequestResponse> {
    const request = await this.joinRequestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException('Solicitud no encontrada');
    await this.assertAdmin(request.organization_id, user.id);
    if (request.status !== 'pending') {
      throw new BadRequestException('La solicitud ya fue procesada');
    }

    request.status = 'rejected';
    await this.joinRequestRepo.save(request);

    const org = await this.orgRepo.findOne({ where: { id: request.organization_id } });
    const notif = await this.notificationsService.create({
      type: NotificationType.JOIN_REJECTED,
      title: 'Solicitud rechazada',
      message: `Tu solicitud para unirte a ${org?.name ?? 'la caballeriza'} fue rechazada.`,
      recipient_id: request.requester_id,
      actor_id: user.id,
      ref_id: request.id,
    });
    await this.gateway.sendToUser(request.requester_id, notif);

    return this.toJoinRequestResponse(request);
  }
}
