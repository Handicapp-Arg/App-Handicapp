import { ForbiddenException } from '@nestjs/common';
import { PlansService } from './plans.service';
import type { User } from '../auth/user.entity';

/** Propietario en plan gratis (3 caballos) que ya tiene 3. */
function servicio() {
  const planGratis = { name: 'Gratis', horse_limit: 3, features: [], price_ars: 0 };
  const userRepo = {};
  const horseRepo = { count: jest.fn(() => Promise.resolve(3)) };
  const orgRepo = {};
  const planRepo = { findOne: jest.fn(() => Promise.resolve(planGratis)) };
  const svc = new PlansService(userRepo as never, horseRepo as never, orgRepo as never, planRepo as never);
  const user = { id: 'u1', role: 'propietario', plan: 'free', plan_expires_at: null } as unknown as User;
  return { svc, user };
}

describe('PlansService: interruptor de cobros', () => {
  const original = process.env.COBROS_ACTIVOS;
  afterEach(() => {
    process.env.COBROS_ACTIVOS = original;
  });

  it('apagado: sin límite de caballos y con todas las features', async () => {
    delete process.env.COBROS_ACTIVOS;
    const { svc, user } = servicio();
    await expect(svc.assertCanAddHorse(user)).resolves.toBeUndefined();
    await expect(svc.hasFeature('libreta_digital', { user })).resolves.toBe(true);
    await expect(svc.getPlanStatus(user)).resolves.toEqual(
      expect.objectContaining({ is_limited: false, cobros_activos: false }),
    );
  });

  it('encendido: vuelven los límites del plan', async () => {
    process.env.COBROS_ACTIVOS = 'true';
    const { svc, user } = servicio();
    await expect(svc.assertCanAddHorse(user)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(svc.hasFeature('libreta_digital', { user })).resolves.toBe(false);
  });
});
