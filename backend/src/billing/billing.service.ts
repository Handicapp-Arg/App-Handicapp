import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { Bill, BillStatus, BillItem } from './bill.entity';
import { CreateBillDto } from './dto/create-bill.dto';
import { BulkBillDto } from './dto/bulk-bill.dto';
import { PayBillDto } from './dto/pay-bill.dto';
import { armarCuenta, type CuentaCorriente, type ResumenCuenta } from './cuenta-corriente';
import { diaEnZona } from '../common/fechas';
import { User } from '../auth/user.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationsGateway } from '../notifications/notifications.gateway';
import { NotificationType } from '../notifications/notification.entity';
import { assertRelacionComercial } from '../common/relacion-comercial';
import { rolFactura } from '../common/permisos';

/** Resultado de `POST /billing/bulk`. */
export interface EmisionMasiva {
  batch_id: string;
  /** Las facturas generadas (una por caballo), ya enviadas. */
  creadas: Bill[];
  /** Caballos que no se facturaron y por qué. */
  omitidos: { horse_id: string; horse_name: string; motivo: string }[];
  /** Suma de lo emitido. */
  total: number;
  currency: 'ARS' | 'USD';
}

/** Una fila de `GET /billing/cuentas-corrientes`. */
export interface CuentaResumida extends ResumenCuenta {
  owner: CuentaCorriente['owner'];
  /** Facturas enviadas a ese propietario. */
  facturas: number;
}

const MONTH_NAMES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

@Injectable()
export class BillingService {
  constructor(
    @InjectRepository(Bill)
    private readonly billRepository: Repository<Bill>,
    private readonly notificationsService: NotificationsService,
    private readonly gateway: NotificationsGateway,
  ) {}

  async findByUser(user: User): Promise<Bill[]> {
    const qb = this.billRepository.createQueryBuilder('b')
      .leftJoinAndSelect('b.horse', 'horse')
      .orderBy('b.year', 'DESC')
      .addOrderBy('b.month', 'DESC');

    if (user.role === 'establecimiento') {
      qb.where('b.establishment_id = :uid', { uid: user.id });
    } else if (user.role === 'propietario') {
      // El borrador es del establecimiento hasta que lo envía: el dueño no lo ve.
      qb.where('b.owner_id = :uid', { uid: user.id })
        .andWhere('b.status != :borrador', { borrador: BillStatus.DRAFT });
    } else if (user.role === 'admin') {
      // admin ve todo
    } else {
      return [];
    }

    return qb.getMany();
  }

  async create(dto: CreateBillDto, user: User): Promise<Bill> {
    if (!rolFactura(user.role)) {
      throw new ForbiddenException('Solo los establecimientos pueden generar facturas');
    }
    if (user.role === 'establecimiento') {
      await assertRelacionComercial(this.billRepository.manager, user.id, dto.owner_id, dto.horse_id);
    }

    const items: BillItem[] = dto.items.map((i) => ({
      description: i.description,
      quantity: i.quantity,
      unit_price: i.unit_price,
      total: parseFloat((i.quantity * i.unit_price).toFixed(2)),
    }));

    const total = items.reduce((sum, i) => sum + i.total, 0);

    const bill = await this.billRepository.save(
      this.billRepository.create({
        horse_id: dto.horse_id,
        establishment_id: user.role === 'establecimiento' ? user.id : dto.owner_id,
        owner_id: dto.owner_id,
        month: dto.month,
        year: dto.year,
        items,
        total: parseFloat(total.toFixed(2)),
        notes: dto.notes ?? null,
        currency: dto.currency ?? 'ARS',
        concept: dto.concept?.trim() || null,
        category: dto.category ?? null,
        issue_date: dto.date?.slice(0, 10) ?? diaEnZona(new Date()),
        status: BillStatus.DRAFT,
      }),
    );

    return dto.send ? this.send(bill.id, user) : bill;
  }

  /**
   * Enviar = emitir: la factura impacta directo en la cuenta del propietario
   * (queda `aprobada`), sin esperar que la apruebe. Él puede observarla después.
   */
  async send(id: string, user: User): Promise<Bill> {
    const bill = await this.findOwned(id, user, 'establecimiento');
    if (bill.status !== BillStatus.DRAFT) {
      throw new BadRequestException('Solo se pueden enviar facturas en borrador');
    }
    bill.status = BillStatus.APPROVED;
    bill.sent_at = new Date();
    const saved = await this.billRepository.save(bill);

    const monthName = MONTH_NAMES[bill.month - 1];
    const notifications = await this.notificationsService.createMany([{
      type: NotificationType.BILL_CREATED,
      title: `Nueva factura — ${bill.horse?.name ?? 'Caballo'}`,
      message: `Factura de ${monthName} ${bill.year} por ${importe(bill.total, bill.currency)}.`,
      recipient_id: bill.owner_id,
      actor_id: user.id,
      horse_id: bill.horse_id,
      // Con el id de la factura la fila puede abrirla u observarla sin buscarla.
      ref_id: bill.id,
    }]);
    for (const n of notifications) this.gateway.sendToUser(n.recipient_id, n);

    return saved;
  }

  /**
   * Emisión masiva: la misma factura (concepto, categoría, monto por caballo,
   * fecha, moneda) para una lista de caballos o para todos los del
   * establecimiento. Genera una por caballo, a nombre de su dueño, ya enviada.
   * Todo o nada: si falla una, no queda ninguna.
   */
  async createBulk(dto: BulkBillDto, user: User): Promise<EmisionMasiva> {
    if (!rolFactura(user.role)) {
      throw new ForbiddenException('Solo los establecimientos pueden generar facturas');
    }
    const establecimientoId = user.role === 'admin' ? dto.establishment_id : user.id;
    if (!establecimientoId) {
      throw new BadRequestException('Indicá el establecimiento (establishment_id)');
    }
    const ids = dto.all_horses ? null : [...new Set(dto.horse_ids ?? [])];
    if (ids && ids.length === 0) {
      throw new BadRequestException('Elegí al menos un caballo o marcá todos');
    }

    // Los caballos del establecimiento: lo tienen como establecimiento o están
    // en una caballeriza suya (la misma regla que `assertRelacionComercial`).
    const caballos: { id: string; name: string; owner_id: string }[] = await this.billRepository.manager.query(
      `SELECT h.id, h.name, h.owner_id
         FROM horses h
        WHERE h.deleted_at IS NULL
          AND (h.establishment_id = $1 OR h.organization_id IN (
                SELECT o.id FROM organizations o WHERE o.owner_id = $1))
          AND ($2::uuid[] IS NULL OR h.id = ANY($2::uuid[]))
        ORDER BY h.name`,
      [establecimientoId, ids],
    );
    if (ids && caballos.length !== ids.length) {
      throw new BadRequestException('Uno o más caballos no están en tu establecimiento');
    }

    // Un caballo propio del establecimiento no tiene a quién facturarle.
    const omitidos = caballos
      .filter((c) => c.owner_id === establecimientoId)
      .map((c) => ({ horse_id: c.id, horse_name: c.name, motivo: 'Es un caballo propio del establecimiento' }));
    const facturables = caballos.filter((c) => c.owner_id !== establecimientoId);
    if (facturables.length === 0) {
      throw new BadRequestException('No hay caballos de propietarios para facturar');
    }

    const fecha = dto.date.slice(0, 10);
    const [anio, mes] = fecha.split('-').map(Number);
    const monto = parseFloat(dto.amount.toFixed(2));
    const currency = dto.currency ?? 'ARS';
    const batch_id = randomUUID();
    const ahora = new Date();

    const creadas = await this.billRepository.manager.transaction((m) =>
      m.save(
        Bill,
        facturables.map((c) =>
          this.billRepository.create({
            horse_id: c.id,
            establishment_id: establecimientoId,
            owner_id: c.owner_id,
            month: mes,
            year: anio,
            items: [{ description: dto.concept, quantity: 1, unit_price: monto, total: monto }],
            total: monto,
            currency,
            notes: dto.notes?.trim() || null,
            concept: dto.concept,
            category: dto.category ?? null,
            issue_date: fecha,
            status: BillStatus.APPROVED,
            sent_at: ahora,
            batch_id,
          }),
        ),
      ),
    );

    // Un aviso por propietario, no uno por caballo.
    const nombre = new Map(facturables.map((c) => [c.id, c.name]));
    const porDueno = new Map<string, Bill[]>();
    for (const b of creadas) porDueno.set(b.owner_id, [...(porDueno.get(b.owner_id) ?? []), b]);
    const avisos = [...porDueno.entries()].map(([ownerId, bills]) => {
      const una = bills.length === 1;
      return {
        type: NotificationType.BILL_CREATED,
        title: una ? `Nueva factura — ${nombre.get(bills[0].horse_id) ?? 'Caballo'}` : `${bills.length} facturas nuevas`,
        message: una
          ? `${dto.concept}: ${importe(monto, currency)}.`
          : `${dto.concept}: ${importe(monto, currency)} por caballo (${bills.length} caballos, ${importe(monto * bills.length, currency)} en total).`,
        recipient_id: ownerId,
        actor_id: user.id,
        horse_id: una ? bills[0].horse_id : null,
        ref_id: una ? bills[0].id : null,
      };
    });
    try {
      const notifications = await this.notificationsService.createMany(avisos);
      for (const n of notifications) this.gateway.sendToUser(n.recipient_id, n);
    } catch {
      // Las facturas ya están emitidas: un aviso caído no las deshace.
    }

    return {
      batch_id,
      creadas,
      omitidos,
      total: parseFloat((monto * creadas.length).toFixed(2)),
      currency,
    };
  }

  /**
   * Compatibilidad con las apps instaladas: aprobar ya no hace falta. Una
   * factura anterior al cambio (todavía `enviada`) pasa a aprobada; una ya
   * aprobada se devuelve tal cual.
   */
  async approve(id: string, user: User): Promise<Bill> {
    const bill = await this.findOwned(id, user, 'propietario');
    if (bill.status === BillStatus.APPROVED) return bill;
    if (bill.status !== BillStatus.SENT) {
      throw new BadRequestException('Solo se pueden aprobar facturas enviadas');
    }
    bill.status = BillStatus.APPROVED;
    return this.billRepository.save(bill);
  }

  /** El propietario observa una factura ya emitida (y todavía impaga). */
  async dispute(id: string, reason: string, user: User): Promise<Bill> {
    const bill = await this.findOwned(id, user, 'propietario');
    if (bill.status !== BillStatus.SENT && bill.status !== BillStatus.APPROVED) {
      throw new BadRequestException('Solo se pueden observar facturas emitidas');
    }
    if (bill.paid_date) {
      throw new BadRequestException('Esta factura ya figura pagada');
    }
    reason = typeof reason === 'string' ? reason.trim().slice(0, 1000) : '';
    if (!reason) throw new BadRequestException('Contá el motivo de la observación');
    bill.status = BillStatus.DISPUTED;
    bill.dispute_reason = reason;
    const saved = await this.billRepository.save(bill);

    const notifications = await this.notificationsService.createMany([{
      type: NotificationType.BILL_DISPUTED,
      title: `Factura disputada — ${bill.horse?.name ?? 'Caballo'}`,
      message: `El propietario disputó la factura. Motivo: ${reason}`,
      recipient_id: bill.establishment_id,
      actor_id: user.id,
      horse_id: bill.horse_id,
      ref_id: bill.id,
    }]);
    for (const n of notifications) this.gateway.sendToUser(n.recipient_id, n);

    return saved;
  }

  /** El establecimiento da por resuelta una observación: la factura vuelve a contar. */
  async resolve(id: string, user: User): Promise<Bill> {
    const bill = await this.findOwned(id, user, 'establecimiento');
    if (bill.status !== BillStatus.DISPUTED) {
      throw new BadRequestException('Esta factura no está observada');
    }
    bill.status = BillStatus.APPROVED;
    return this.billRepository.save(bill);
  }

  /**
   * El establecimiento marca la factura como pagada (o desmarca un pago
   * cargado por error). Pagar una observada la da por resuelta.
   */
  async pay(id: string, dto: PayBillDto, user: User): Promise<Bill> {
    const bill = await this.findOwned(id, user, 'establecimiento');
    if (bill.status === BillStatus.DRAFT) {
      throw new BadRequestException('Primero enviá la factura');
    }
    if (dto.paid === false) {
      bill.paid_date = null;
      bill.paid_by = null;
      bill.payment_note = null;
      return this.billRepository.save(bill);
    }
    const hoy = diaEnZona(new Date());
    const fecha = dto.paid_date?.slice(0, 10) ?? hoy;
    if (fecha > hoy) throw new BadRequestException('La fecha de pago no puede ser futura');
    bill.paid_date = fecha;
    bill.paid_by = user.id;
    bill.payment_note = dto.note?.trim() || null;
    if (bill.status === BillStatus.DISPUTED) bill.status = BillStatus.APPROVED;
    return this.billRepository.save(bill);
  }

  // ─── Cuenta corriente (calculada, solo lectura) ───────────────────────────

  /**
   * Movimientos y saldo de un propietario.
   *  - propietario: la suya (con todos los establecimientos que le facturan);
   *  - establecimiento: la de un propietario con él (solo sus facturas);
   *  - admin: la de cualquiera, completa.
   */
  async cuentaCorriente(ownerId: string, user: User): Promise<CuentaCorriente> {
    if (user.role === 'propietario') {
      if (ownerId !== user.id) throw new ForbiddenException('No tenés acceso a esa cuenta');
    } else if (!rolFactura(user.role)) {
      throw new ForbiddenException('No tenés acceso a la cuenta corriente');
    }

    const where: Record<string, unknown> = { owner_id: ownerId, status: Not(BillStatus.DRAFT) };
    if (user.role === 'establecimiento') where.establishment_id = user.id;
    const bills = await this.billRepository.find({
      where,
      relations: { horse: true, establishment: true },
      select: {
        id: true, horse_id: true, establishment_id: true, owner_id: true, month: true, year: true,
        items: true, total: true, currency: true, status: true, concept: true, category: true,
        issue_date: true, paid_date: true, payment_note: true, created_at: true,
        horse: { id: true, name: true },
        establishment: { id: true, name: true },
      },
    });

    const m = this.billRepository.manager;
    if (user.role === 'establecimiento' && bills.length === 0) {
      // Sin facturas todavía: solo se muestra si ese propietario tiene (o
      // co-posee) un caballo en el establecimiento.
      const relacion: unknown[] = await m.query(
        `SELECT 1 FROM horses h
          WHERE h.deleted_at IS NULL
            AND (h.owner_id = $1 OR EXISTS (
                  SELECT 1 FROM horse_users hu
                   WHERE hu.horse_id = h.id AND hu.user_id = $1 AND hu.role = 'owner'))
            AND (h.establishment_id = $2 OR h.organization_id IN (
                  SELECT o.id FROM organizations o WHERE o.owner_id = $2))
          LIMIT 1`,
        [ownerId, user.id],
      );
      if (!relacion.length) throw new ForbiddenException('Ese propietario no tiene caballos en tu establecimiento');
    }

    const duenos: CuentaCorriente['owner'][] = await m.query(
      `SELECT id, name, email, phone FROM users WHERE id = $1`,
      [ownerId],
    );
    if (!duenos[0]) throw new NotFoundException('Propietario no encontrado');

    return { owner: duenos[0], ...armarCuenta(bills) };
  }

  /** Todos los propietarios a los que el establecimiento les facturó, con su saldo. Los que más deben, primero. */
  async cuentasCorrientes(user: User): Promise<CuentaResumida[]> {
    if (!rolFactura(user.role)) {
      throw new ForbiddenException('No tenés acceso a la cuenta corriente');
    }
    const where: Record<string, unknown> = { status: Not(BillStatus.DRAFT) };
    if (user.role === 'establecimiento') where.establishment_id = user.id;
    const bills = await this.billRepository.find({
      where,
      select: {
        id: true, horse_id: true, establishment_id: true, owner_id: true, month: true, year: true,
        total: true, currency: true, status: true, issue_date: true, paid_date: true, created_at: true,
      },
      loadEagerRelations: false,
    });
    const porDueno = new Map<string, Bill[]>();
    for (const b of bills) porDueno.set(b.owner_id, [...(porDueno.get(b.owner_id) ?? []), b]);
    if (porDueno.size === 0) return [];

    const duenos: CuentaCorriente['owner'][] = await this.billRepository.manager.query(
      `SELECT id, name, email, phone FROM users WHERE id = ANY($1::uuid[])`,
      [[...porDueno.keys()]],
    );
    const debe = (c: CuentaResumida) => c.saldos.reduce((s, x) => s + Math.max(x.debe, 0), 0);
    return duenos
      .map((owner) => {
        const suyas = porDueno.get(owner.id) ?? [];
        const { al_dia, saldos } = armarCuenta(suyas);
        return { owner, al_dia, saldos, facturas: suyas.length };
      })
      .sort((a, b) => debe(b) - debe(a) || (a.owner.name ?? '').localeCompare(b.owner.name ?? '', 'es'));
  }

  async remove(id: string, user: User): Promise<void> {
    const bill = await this.findOwned(id, user, 'establecimiento');
    if (bill.status !== BillStatus.DRAFT) {
      throw new BadRequestException('Solo se pueden eliminar facturas en borrador');
    }
    await this.billRepository.remove(bill);
  }

  private async findOwned(id: string, user: User, expectedRole: string): Promise<Bill> {
    const bill = await this.billRepository.findOne({
      where: { id },
      relations: ['horse', 'establishment', 'owner'],
    });
    if (!bill) throw new NotFoundException('Factura no encontrada');

    if (user.role === 'admin') return bill;
    if (expectedRole === 'any') {
      if (bill.establishment_id !== user.id && bill.owner_id !== user.id) {
        throw new ForbiddenException('No tenés acceso a esta factura');
      }
      if (bill.establishment_id !== user.id && bill.status === BillStatus.DRAFT) {
        throw new NotFoundException('Factura no encontrada');
      }
      return bill;
    }
    if (expectedRole === 'establecimiento' && bill.establishment_id !== user.id) {
      throw new ForbiddenException('No tenés acceso a esta factura');
    }
    if (expectedRole === 'propietario' && bill.owner_id !== user.id) {
      throw new ForbiddenException('No tenés acceso a esta factura');
    }
    return bill;
  }

  async generatePdf(id: string, user: User): Promise<{ pdf: Uint8Array; filename: string }> {
    const bill = await this.findOwned(id, user, 'any');
    const MONTH_NAMES_LOCAL = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595, 842]); // A4
    const { width, height } = page.getSize();
    const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const regularFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const dark = rgb(0.06, 0.12, 0.24); // #0f1f3d
    const gray = rgb(0.42, 0.45, 0.50);
    const white = rgb(1, 1, 1);

    // Header background
    page.drawRectangle({ x: 0, y: height - 90, width, height: 90, color: dark });

    // Título
    page.drawText('HandicApp', { x: 40, y: height - 38, size: 22, font: boldFont, color: white });
    page.drawText('Factura de pensión', { x: 40, y: height - 62, size: 11, font: regularFont, color: rgb(0.7, 0.75, 0.85) });

    // Mes/año en el header derecho
    const periodText = `${MONTH_NAMES_LOCAL[bill.month - 1]} ${bill.year}`;
    const periodW = boldFont.widthOfTextAtSize(periodText, 16);
    page.drawText(periodText, { x: width - 40 - periodW, y: height - 42, size: 16, font: boldFont, color: white });
    const statusText = bill.status.toUpperCase();
    const statusW = regularFont.widthOfTextAtSize(statusText, 10);
    page.drawText(statusText, { x: width - 40 - statusW, y: height - 62, size: 10, font: regularFont, color: rgb(0.6, 0.7, 0.9) });

    let y = height - 120;

    // Datos principales
    const drawLabel = (label: string, value: string, yPos: number) => {
      page.drawText(label, { x: 40, y: yPos, size: 9, font: regularFont, color: gray });
      page.drawText(value, { x: 40, y: yPos - 14, size: 11, font: boldFont, color: dark });
    };

    drawLabel('Establecimiento', bill.establishment?.name ?? '-', y);
    drawLabel('Propietario', bill.owner?.name ?? '-', y - 50);
    drawLabel('Caballo', bill.horse?.name ?? '-', y - 100);

    // Línea separadora
    y -= 140;
    page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 1, color: rgb(0.9, 0.9, 0.9) });
    y -= 20;

    // Tabla de items
    page.drawText('Detalle', { x: 40, y, size: 10, font: boldFont, color: dark });
    page.drawText('Cant.', { x: 360, y, size: 10, font: boldFont, color: dark });
    page.drawText('P. Unit.', { x: 420, y, size: 10, font: boldFont, color: dark });
    page.drawText('Total', { x: 510, y, size: 10, font: boldFont, color: dark });
    y -= 6;
    page.drawLine({ start: { x: 40, y }, end: { x: width - 40, y }, thickness: 0.5, color: rgb(0.85, 0.85, 0.85) });
    y -= 16;

    for (const item of bill.items) {
      if (y < 100) break;
      page.drawText(item.description, { x: 40, y, size: 10, font: regularFont, color: dark, maxWidth: 300 });
      page.drawText(String(item.quantity), { x: 360, y, size: 10, font: regularFont, color: dark });
      page.drawText(`${bill.currency} ${Number(item.unit_price).toLocaleString('es-AR')}`, { x: 400, y, size: 10, font: regularFont, color: dark });
      page.drawText(`${bill.currency} ${Number(item.total).toLocaleString('es-AR')}`, { x: 490, y, size: 10, font: regularFont, color: dark });
      y -= 20;
    }

    // Total
    y -= 10;
    page.drawRectangle({ x: 380, y: y - 8, width: width - 420, height: 30, color: dark });
    page.drawText('TOTAL', { x: 390, y: y + 5, size: 10, font: boldFont, color: white });
    page.drawText(`${bill.currency} ${Number(bill.total).toLocaleString('es-AR')}`, { x: 440, y: y + 5, size: 12, font: boldFont, color: white });

    // Footer
    if (bill.notes) {
      page.drawText('Notas:', { x: 40, y: 80, size: 9, font: boldFont, color: gray });
      page.drawText(bill.notes, { x: 40, y: 65, size: 9, font: regularFont, color: gray, maxWidth: 400 });
    }
    page.drawText('Generado con HandicApp', { x: 40, y: 30, size: 9, font: regularFont, color: rgb(0.75, 0.75, 0.75) });

    const pdfBytes = await pdfDoc.save();
    const filename = `factura-${bill.horse?.name ?? 'caballo'}-${MONTH_NAMES_LOCAL[bill.month - 1]}-${bill.year}.pdf`;
    return { pdf: pdfBytes, filename };
  }
}

/** "$ 12.500" o "US$ 300": el importe con su moneda, para los avisos. */
function importe(monto: number | string, currency: 'ARS' | 'USD'): string {
  const n = Number(monto).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  return currency === 'USD' ? `US$ ${n}` : `$${n}`;
}
