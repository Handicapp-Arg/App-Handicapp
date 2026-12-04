import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { IsStrongPassword } from './password.decorator';

export const ROLES_DE_REGISTRO_PUBLICO = ['propietario', 'establecimiento', 'veterinario'];

export class RegisterDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase().trim() : value))
  @IsEmail()
  email: string;

  @IsStrongPassword()
  password: string;

  @IsNotEmpty()
  name: string;

  /**
   * Solo los roles que una persona puede elegir al registrarse sola. Admin y los
   * roles operativos (encargado, jinete, peón) llegan únicamente por invitación:
   * en ese caso el rol sale de la invitación y este campo se ignora.
   */
  @IsIn(ROLES_DE_REGISTRO_PUBLICO, { message: 'Elegí propietario, establecimiento o veterinario' })
  role: string;

  // Si viene, el usuario se registra aceptando una invitación a una organización:
  // el rol de plataforma se deriva del role_in_org de la invitación y se lo suma como miembro.
  @IsOptional()
  @IsString()
  invitation_token?: string;
}
