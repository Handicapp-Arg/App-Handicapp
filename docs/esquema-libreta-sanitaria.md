# Esquema de exportación de la libreta sanitaria

`handicapp/libreta-sanitaria-equina`, versión **1.0.0**.

Formato de intercambio de la libreta sanitaria de uno o varios equinos, pensado para entregar a SENASA o a otro sistema. Lo genera el backend (`backend/src/medical/libreta-export.ts`); los tests están en `libreta-export.spec.ts`.

## Cómo se pide

| Alcance | Ruta | Quién |
|---|---|---|
| Un caballo | `GET /api/horses/:horseId/libreta-sanitaria/exportacion?formato=json\|csv` | Quien tiene acceso a la ficha del caballo (propietario, copropietario, establecimiento, gestión de la caballeriza, veterinario asignado, admin). Jinete y peón no. |
| Una caballeriza | `GET /api/organizations/:orgId/libreta-sanitaria/exportacion?formato=json\|csv` | Admin de la caballeriza. |

- Autenticación: `Authorization: Bearer <token>` (JWT de la sesión).
- `formato` es opcional: por defecto `json`. Otro valor responde 400.
- La respuesta viene como archivo adjunto (`Content-Disposition: attachment`) y sin caché (`Cache-Control: no-store`).
- Cada exportación queda en el registro de auditoría (`entity_type = libreta`, `action = exportacion`) con quién, cuándo, desde dónde y el formato.

## Versionado

`version_esquema` sigue semver:
- **minor** (1.1.0): se agrega un campo. Un lector de 1.0.0 lo puede ignorar.
- **major** (2.0.0): se quita, se renombra o cambia el significado de un campo.

Las fechas sin hora son `YYYY-MM-DD`. Las fechas con hora son ISO 8601 en UTC (`2026-12-07T13:19:29.325Z`). Los campos sin dato van como `null`, nunca se omiten.

## JSON

```jsonc
{
  "esquema": "handicapp/libreta-sanitaria-equina",
  "version_esquema": "1.0.0",
  "generado_en": "2026-12-07T13:19:29.325Z",
  "generado_por": { "usuario_id": "uuid", "nombre": "texto", "rol": "propietario" },
  "sistema": {
    "nombre": "HandicApp",
    "advertencia": "Registro de apoyo … no reemplaza la LSE/LSED de SENASA mientras no esté homologada"
  },
  "equinos": [ /* Equino */ ]
}
```

### Equino

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | uuid | Identificador del caballo en HandicApp. |
| `nombre` | texto | |
| `sexo` | `macho` · `hembra` · `castrado` · null | |
| `fecha_nacimiento` | fecha · null | |
| `pelaje` | texto · null | |
| `raza` | texto · null | |
| `registro_genealogico` | `{ numero, entidad }` · null | `entidad`: `studbook_ar`, `sra`, `accc`, `aqha`, `other`. |
| `identificacion.microchip` | objeto · null | `numero` (15 dígitos), `norma` (`ISO 11784/11785`), `tipo_codigo` (`pais` o `fabricante`), `codigo` (3 primeros dígitos: país ISO 3166 o fabricante). |
| `identificacion.aviso` | texto · null | Si no tiene microchip: aviso de la obligación para movilizar desde el 01/03/2027 (Res. SENASA 831/2026, art. 3). |
| `radicacion.renspa` | texto · null | RENSPA que vale para el caballo, formato `NN.NNN.N.NNNNN/NN`. |
| `radicacion.renspa_origen` | `caballo` · `caballeriza` · null | `caballeriza` si el caballo no tiene RENSPA propio y vale el de su caballeriza. |
| `radicacion.establecimiento` | `{ id, nombre }` · null | Establecimiento donde está alojado. |
| `radicacion.caballeriza` | `{ id, nombre }` · null | Caballeriza (organización) que lo gestiona. |
| `propietario` | `{ id, nombre }` · null | Propietario principal. |
| `copropietarios` | `[{ id, nombre, porcentaje }]` | Tenencia; vacío si no se cargó. |
| `tenedor` | `{ id, nombre }` · null | Quien lo tiene a cargo (el establecimiento), si no es el propietario. |
| `estado_sanitario` | `[EstadoEnfermedad]` | Una fila por enfermedad de la libreta. |
| `registros` | `[Registro]` | Todos los registros, del más nuevo al más viejo, **incluidos los anulados**. |

### EstadoEnfermedad

| Campo | Tipo | Descripción |
|---|---|---|
| `enfermedad` | `aie` · `encefalomielitis` · `influenza` · `tetanos` · `desparasitacion` | |
| `nombre` | texto | Nombre para mostrar. |
| `estado` | `verde` · `amarillo` · `rojo` · `sin_datos` | Vigente, por vencer (15 días), vencida, nunca cargada. |
| `vence` | fecha · null | |
| `registro_id` | uuid · null | Registro que define el estado. |

Vigencias usadas para calcular el vencimiento cuando no se informa: AIE 60 días, influenza 90, encefalomielitis 365, tétanos 365, desparasitación 180. Los registros anulados no cuentan.

### Registro

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | uuid | |
| `tipo` | `vacuna` · `desparasitacion` · `analisis` · `tratamiento` · `sanidad` | |
| `enfermedades` | `[clave]` | Enfermedades oficiales que cubre según su nombre. |
| `nombre` | texto | Como lo cargó el usuario. |
| `fecha` | fecha | Fecha de aplicación o de extracción. |
| `vencimiento` | fecha · null | Próxima dosis o vencimiento del análisis. |
| `resultado` | texto · null | **Siempre null en 1.0.0**: HandicApp todavía no guarda el resultado del análisis en un campo propio. |
| `laboratorio_o_marca` | texto · null | Laboratorio del análisis o marca de la vacuna (mismo campo en HandicApp). |
| `lote_o_protocolo` | texto · null | Lote de la vacuna o número de protocolo del análisis. |
| `observaciones` | texto · null | |
| `cargado_por` | Firmante | Quién lo cargó. |
| `cargado_en` | fecha y hora | |
| `estado` | `vigente` · `anulado` | Un registro no se borra: se anula. |
| `anulacion` | `{ fecha, por, motivo }` · null | |

### Firmante

| Campo | Tipo | Descripción |
|---|---|---|
| `usuario_id` | uuid · null | |
| `nombre` | texto · null | Nombre al momento de cargar el registro. |
| `rol` | `veterinario` · `propietario` · `establecimiento` · `encargado` · `jinete` · `peon` · `administrador` · null | |
| `matricula` | texto · null | Solo para veterinarios. Es la matrícula que tenía **al firmar** (sale del registro de auditoría), aunque después la cambie o borre su cuenta. |
| `provincia_matricula` | texto · null | |
| `matricula_verificada` | booleano | `true` si la matrícula estaba aprobada por HandicApp al firmar. No es una validación oficial de SENASA. |

## CSV

- UTF-8 con BOM, separador coma, todas las celdas entre comillas dobles (RFC 4180), fin de línea CRLF.
- Una fila por registro. Un caballo sin registros aparece igual, con las columnas del registro vacías.
- `enfermedades` separa las claves con `|`. `matricula_verificada` es `si` o `no`.

Columnas, en orden:

```
version_esquema, equino_id, equino_nombre, microchip, renspa, renspa_origen,
propietario, tenedor, caballeriza,
registro_id, tipo, enfermedades, nombre, fecha, vencimiento, resultado,
laboratorio_o_marca, lote_o_protocolo, observaciones,
cargado_por, rol, matricula, provincia_matricula, matricula_verificada, cargado_en,
estado, anulado_en, motivo_anulacion
```

## A implementar (versiones futuras)

- `resultado` del análisis (AIE: negativo/positivo) y laboratorio en campos separados de la marca de vacuna.
- Número de LSE en papel, LSED o Pasaporte Equino Digitalizado del caballo.
- CUIT del veterinario firmante y del titular del RENSPA.
- Firma digital del documento exportado (hoy la integridad se respalda en el registro de auditoría).
- El formato definitivo lo fija SENASA en los lineamientos de homologación (Res. 831/2026, art. 19): este esquema se adaptará a ese formato.
