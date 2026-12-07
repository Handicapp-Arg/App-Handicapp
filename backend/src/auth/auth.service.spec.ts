import * as bcrypt from 'bcrypt';
import { BadRequestException } from '@nestjs/common';
import { AuthService, hashResetToken, hashToken } from './auth.service';
import { tokenVigente } from './token-vigente';
import type { User } from './user.entity';

function armar(usuario: Partial<User> | null) {
  const qb: Record<'addSelect' | 'where' | 'getOne', jest.Mock> = {
    addSelect: jest.fn(),
    where: jest.fn(),
    getOne: jest.fn(() => Promise.resolve(usuario)),
  };
  qb.addSelect.mockReturnValue(qb);
  qb.where.mockReturnValue(qb);
  const userRepository = {
    createQueryBuilder: jest.fn(() => qb),
    findOne: jest.fn(() => Promise.resolve(usuario)),
    update: jest.fn(() => Promise.resolve()),
    save: jest.fn((u: unknown) => Promise.resolve(u)),
  };
  const refreshTokenRepository = {
    delete: jest.fn(() => Promise.resolve()),
    create: jest.fn((x: unknown) => x),
    save: jest.fn((x: unknown) => Promise.resolve(x)),
  };
  const emailService = { sendPasswordReset: jest.fn(() => Promise.resolve()) };
  const jwtService = { sign: jest.fn(() => 'jwt-nuevo') };
  const svc = new AuthService(
    userRepository as never,
    refreshTokenRepository as never,
    {} as never,
    {} as never,
    jwtService as never,
    {} as never,
    emailService as never,
    {} as never,
    { registrar: jest.fn(), registrarVarios: jest.fn() } as never,
  );

  return { svc, qb, userRepository, refreshTokenRepository, emailService };
}

describe('tokenVigente', () => {
  it('sin corte, todo token vale', () => {
    expect(tokenVigente(1, null)).toBe(true);
  });
  it('un token emitido antes del corte no vale; uno del mismo segundo o posterior, sí', () => {
    const corte = new Date('2026-12-03T10:00:00.700Z');
    const seg = Math.floor(corte.getTime() / 1000);
    expect(tokenVigente(seg - 1, corte)).toBe(false);
    expect(tokenVigente(seg, corte)).toBe(true);
    expect(tokenVigente(seg + 60, corte)).toBe(true);
  });
  it('un token sin iat no vale si hubo corte', () => {
    expect(tokenVigente(undefined, new Date())).toBe(false);
  });
});

describe('AuthService: recuperar contraseña', () => {
  it('guarda el HASH del token, no el token que viaja por email', async () => {
    const { svc, userRepository, emailService } = armar({
      id: 'u1',
      email: 'a@b.com',
      name: 'A',
    });
    await svc.forgotPassword('a@b.com');
    const guardado = (userRepository.update.mock.calls[0] as unknown[])[1] as {
      reset_token: string;
    };
    const link = (
      (emailService.sendPasswordReset.mock.calls[0] as unknown[])[0] as {
        resetLink: string;
      }
    ).resetLink;
    const enClaro = new URL(link).searchParams.get('token')!;
    expect(guardado.reset_token).toBe(hashResetToken(enClaro));
    expect(guardado.reset_token).not.toBe(enClaro);
  });

  it('con un email que no existe responde igual y no manda nada', async () => {
    const { svc, emailService } = armar(null);
    await expect(svc.forgotPassword('nadie@b.com')).resolves.toBeUndefined();
    expect(emailService.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('resetear busca por hash, borra el token (un uso) y corta todas las sesiones', async () => {
    const { svc, qb, userRepository, refreshTokenRepository } = armar({
      id: 'u1',
      reset_token: hashResetToken('tok'),
      reset_token_expires: new Date(Date.now() + 60_000),
    });
    await svc.resetPassword('tok', 'nueva1234');
    expect(qb.where).toHaveBeenCalledWith('user.reset_token = :token', {
      token: hashResetToken('tok'),
    });
    const cambios = (
      userRepository.update.mock.calls[0] as unknown[]
    )[1] as Record<string, unknown>;
    expect(cambios.reset_token).toBeNull();
    expect(cambios.tokens_valid_after).toBeInstanceOf(Date);
    expect(refreshTokenRepository.delete).toHaveBeenCalledWith({
      user_id: 'u1',
    });
  });

  it('un token vencido no sirve', async () => {
    const { svc } = armar({
      id: 'u1',
      reset_token_expires: new Date(Date.now() - 1000),
    });
    await expect(svc.resetPassword('tok', 'nueva1234')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('AuthService.changePassword', () => {
  it('corta las sesiones anteriores y devuelve un par nuevo', async () => {
    const password = await bcrypt.hash('vieja1234', 4);
    const { svc, userRepository, refreshTokenRepository } = armar({
      id: 'u1',
      role: 'propietario',
      password,
    });
    const out = await svc.changePassword({ id: 'u1' } as User, {
      currentPassword: 'vieja1234',
      newPassword: 'nueva1234',
    });
    const guardado = (
      userRepository.save.mock.calls[0] as unknown[]
    )[0] as Partial<User>;
    expect(guardado.tokens_valid_after).toBeInstanceOf(Date);
    expect(refreshTokenRepository.delete).toHaveBeenCalledWith({
      user_id: 'u1',
    });
    expect(out.accessToken).toBe('jwt-nuevo');
    expect(out.refreshToken).toEqual(expect.any(String));
  });
});

describe('AuthService: refresh tokens', () => {
  it('se guardan hasheados y el que vuelve al cliente es el valor en claro', async () => {
    const password = await bcrypt.hash('clave1234', 4);
    const { svc, refreshTokenRepository } = armar({
      id: 'u1',
      role: 'propietario',
      password,
    });
    const { refreshToken } = await svc.login({
      email: 'a@b.com',
      password: 'clave1234',
    });
    const guardado = (
      refreshTokenRepository.create.mock.calls[0] as unknown[]
    )[0] as { token: string };
    expect(guardado.token).toBe(hashToken(refreshToken));
    expect(guardado.token).not.toBe(refreshToken);
  });
});

describe('AuthService.updateProfile: cambio de email', () => {
  const actual = () => ({ id: 'u1', email: 'yo@mail.com', name: 'Yo' }) as User;

  it('sin la contraseña actual no deja cambiar el email', async () => {
    const hash = await bcrypt.hash('Clave-1234', 4);
    const { svc, userRepository } = armar({ id: 'u1', email: 'yo@mail.com', password: hash });
    await expect(svc.updateProfile(actual(), { email: 'otro@mail.com' })).rejects.toThrow('contraseña actual');
    await expect(
      svc.updateProfile(actual(), { email: 'otro@mail.com', currentPassword: 'mal' }),
    ).rejects.toThrow('contraseña actual es incorrecta');
    expect(userRepository.save).not.toHaveBeenCalled();
  });

  it('con la contraseña correcta lo cambia, en minúsculas', async () => {
    const hash = await bcrypt.hash('Clave-1234', 4);
    const { svc, userRepository } = armar({ id: 'u1', email: 'yo@mail.com', password: hash });
    userRepository.findOne
      .mockImplementationOnce(() => Promise.resolve(null)) // el email nuevo está libre
      .mockImplementationOnce(() => Promise.resolve({ id: 'u1', email: 'otro@mail.com' } as User));
    await svc.updateProfile(actual(), { email: ' Otro@Mail.com ', currentPassword: 'Clave-1234' });
    expect(userRepository.save).toHaveBeenCalledWith(expect.objectContaining({ email: 'otro@mail.com' }));
    expect(userRepository.save).not.toHaveBeenCalledWith(expect.objectContaining({ currentPassword: expect.anything() }));
  });

  it('cambiar solo el nombre no pide contraseña', async () => {
    const { svc, userRepository } = armar({ id: 'u1', email: 'yo@mail.com' });
    await svc.updateProfile(actual(), { name: 'Nuevo' });
    expect(userRepository.save).toHaveBeenCalledWith(expect.objectContaining({ name: 'Nuevo' }));
  });
});
