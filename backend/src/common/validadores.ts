import { Transform } from 'class-transformer';
import { registerDecorator, type ValidationOptions } from 'class-validator';
import {
  normalizarMicrochip,
  validarMicrochip,
  validarRenspa,
} from './identificacion';

/**
 * Validadores de DTO para la identificación oficial (microchip y RENSPA). La
 * regla vive en `identificacion.ts`, la misma que usan la web y el móvil: acá
 * solo se la engancha a class-validator. `null` y `''` pasan (borran el dato);
 * el `@IsOptional` de cada DTO decide si el campo puede faltar.
 */

function vacio(v: unknown): boolean {
  return v === null || v === undefined || v === '';
}

/** Normaliza el microchip (sin espacios ni guiones) y `''` → null. */
export const NormalizarMicrochip = () =>
  Transform(({ value }) =>
    typeof value === 'string' ? normalizarMicrochip(value) || null : value,
  );

/** Normaliza el RENSPA al formato de SENASA cuando es válido, y `''` → null. */
export const NormalizarRenspa = () =>
  Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    if (!value.trim()) return null;
    const r = validarRenspa(value);
    return r.ok ? r.valor : value;
  });

export function IsMicrochip(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isMicrochip',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (v: unknown) =>
          vacio(v) || (typeof v === 'string' && validarMicrochip(v).ok),
        defaultMessage: (args) => {
          const r = validarMicrochip(String(args?.value ?? ''));
          return r.ok ? 'Microchip inválido' : r.error;
        },
      },
    });
}

export function IsRenspa(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isRenspa',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (v: unknown) =>
          vacio(v) || (typeof v === 'string' && validarRenspa(v).ok),
        defaultMessage: (args) => {
          const r = validarRenspa(String(args?.value ?? ''));
          return r.ok ? 'RENSPA inválido' : r.error;
        },
      },
    });
}
