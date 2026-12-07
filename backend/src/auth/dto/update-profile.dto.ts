import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, ValidateIf, registerDecorator } from 'class-validator';
import { normalizarCuit, validarCuit } from '../../common/cuit';
import { IsStrongPassword } from './password.decorator';

/** Ids de tono de la paleta de avatar (debe coincidir con avatar-color en web/móvil). */
const AVATAR_COLOR_IDS = [
  'cuero', 'terracota', 'ocre', 'oliva', 'herrumbre', 'piedra', 'vino', 'musgo',
] as const;

/** CUIT con dígito verificador válido (con o sin guiones). */
function EsCuit(): PropertyDecorator {
  return (target, propertyName) =>
    registerDecorator({
      name: 'esCuit',
      target: target.constructor,
      propertyName: propertyName as string,
      validator: {
        validate: (v: unknown) => typeof v === 'string' && validarCuit(v).ok,
        defaultMessage: (args) => {
          const r = validarCuit(typeof args?.value === 'string' ? args.value : '');
          return r.ok ? 'CUIT inválido' : r.error;
        },
      },
    });
}

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.toLowerCase().trim() : value))
  @IsEmail()
  email?: string;

  /** Obligatoria solo para cambiar el email: sin ella, una sesión robada podría quedarse con la cuenta. */
  @IsOptional()
  @IsString()
  currentPassword?: string;

  @IsOptional()
  @IsNotEmpty()
  name?: string;

  // null = volver a color automático; un id válido = color elegido.
  @IsOptional()
  @IsIn([...AVATAR_COLOR_IDS, null])
  avatar_color?: string | null;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsBoolean()
  whatsapp_opt_in?: boolean;

  /** CUIT del veterinario o del titular. Vacío o null lo borra. Se guarda en 11 dígitos. */
  @IsOptional()
  @Transform(({ value }) =>
    value === null || (typeof value === 'string' && value.trim() === '')
      ? null
      : typeof value === 'string' ? normalizarCuit(value) : value,
  )
  @ValidateIf((o: UpdateProfileDto) => o.cuit !== null)
  @EsCuit()
  cuit?: string | null;
}

export class ChangePasswordDto {
  @IsNotEmpty()
  currentPassword: string;

  @IsStrongPassword()
  newPassword: string;
}
