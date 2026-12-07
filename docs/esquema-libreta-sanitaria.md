# Esquema de exportación de la libreta sanitaria

`handicapp/libreta-sanitaria-equina`, versión **1.1.0**.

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

### Cambios

- **1.1.0** (dic-2026): `resultado` deja de ir siempre null; campos nuevos `laboratorio`, `marca`, `protocolo`, `lote` y `cargado_por.cuit` en cada registro; `propietario.cuit` y `radicacion.titular_cuit` en el equino; siete columnas CSV nuevas al final. `laboratorio_o_marca` y `lote_o_protocolo` se mantienen para lectores de 1.0.0.
- **1.0.0** (dic-2026): primera versión.

Las fechas sin hora son `YYYY-MM-DD`. Las fechas con hora son ISO 8601 en UTC (`2026-12-07T13:19:29.325Z`). Los campos sin dato van como `null`, nunca se omiten.

## JSON

```jsonc
{
  "esquema": "handicapp/libreta-sanitaria-equina",
  "version_esquema": "1.1.0",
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
| `radicacion.caballeriza` | `{ id, nombre }` · null | Caballeriza (organización) que lo gestiona. Sale del establecimiento: si el caballo cambia de establecimiento, cambia también la caballeriza. |
| `radicacion.titular_cuit` | texto · null | **1.1.0.** CUIT (11 dígitos) del titular del RENSPA: el propietario si el RENSPA es del caballo; el dueño de la caballeriza si es de ella. null si no lo cargó. |
| `propietario` | `{ id, nombre, cuit }` · null | Propietario principal. `cuit` (11 dígitos · null) desde 1.1.0. |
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

Desde 1.1.0 (también en el semáforo de la app): un análisis de AIE con resultado `negativo` o `positivo` cumple la fila de AIE; con `positivo` el estado es `rojo` aunque no haya vencido; con `pendiente` no cuenta (vale el anterior). Un análisis sin resultado no cuenta, como en 1.0.0.

### Registro

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | uuid | |
| `tipo` | `vacuna` · `desparasitacion` · `analisis` · `tratamiento` · `sanidad` | |
| `enfermedades` | `[clave]` | Enfermedades oficiales que cubre según su nombre. |
| `nombre` | texto | Como lo cargó el usuario. |
| `fecha` | fecha | Fecha de aplicación o de extracción. |
| `vencimiento` | fecha · null | Próxima dosis o vencimiento del análisis. |
| `resultado` | `negativo` · `positivo` · `pendiente` · null | Resultado del análisis (AIE…). null si no se informó (siempre null en 1.0.0). |
| `laboratorio` | texto · null | **1.1.0.** Laboratorio del análisis. |
| `marca` | texto · null | **1.1.0.** Marca de la vacuna o del producto. |
| `protocolo` | texto · null | **1.1.0.** Número de protocolo del análisis. |
| `lote` | texto · null | **1.1.0.** Lote de la vacuna o del producto. |
| `laboratorio_o_marca` | texto · null | Compatibilidad con 1.0.0. En un análisis, `laboratorio` (o `marca` si no hay); en el resto, `marca` (o `laboratorio`). |
| `lote_o_protocolo` | texto · null | Compatibilidad con 1.0.0. En un análisis, `protocolo` (o `lote`); en el resto, `lote` (o `protocolo`). |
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
| `cuit` | texto · null | **1.1.0.** CUIT del veterinario (11 dígitos, dígito verificador validado) al firmar, de la auditoría. null para otros roles o si no lo había cargado. |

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
estado, anulado_en, motivo_anulacion,
laboratorio, marca, protocolo, lote, cuit_firmante, propietario_cuit, titular_renspa_cuit
```

La última fila es de 1.1.0: va al final para que un lector de 1.0.0 que lee por posición no se corra.

## Registro de auditoría (exportación e integridad)

Aparte de la libreta, el admin de la plataforma exporta el registro de auditoría completo:

| Ruta | Qué hace |
|---|---|
| `GET /api/auditoria/verificar` | Recorre la cadena de hashes y responde `{ ok, version, total, verificadas, ultimo_hash, ruptura, verificado_en }`. `ruptura` es la primera fila modificada, borrada o intercalada (`{ secuencia, id, motivo }`), o null. |
| `GET /api/auditoria/exportacion?formato=json\|csv` | Toda la auditoría (esquema `handicapp/registro-auditoria` 1.0.0), en orden de `secuencia`. El JSON trae la fórmula del hash y termina con la verificación. La exportación queda auditada. |

Cada evento lleva `secuencia` (1, 2, 3…), `hash_anterior` y `hash`. Fórmula (versión `v1`):

```
hash = hex(sha256(utf8("v1|" + campos.join("|"))))
campo = null ? "~" : largo_en_caracteres + ":" + valor
campos = secuencia, id, created_at, entity_type, entity_id, horse_id, organization_id,
         action, actor_id, actor_name, actor_role, actor_vet_license, actor_vet_province,
         actor_vet_status, actor_cuit, ip, platform, user_agent, changes, detail, hash_anterior
```

`created_at` va en UTC con microsegundos (`2026-12-07T13:19:29.325123Z`) y `changes` es el texto exacto de jsonb (en el JSON, `changes_texto`). Para recalcular la cadena por fuera usar el JSON: en el CSV una celda vacía no distingue null de texto vacío.

## A implementar (versiones futuras)

- Número de LSE en papel, LSED o Pasaporte Equino Digitalizado del caballo.
- CUIT del titular del RENSPA de una caballeriza cargado aparte (hoy es el CUIT de su dueño en HandicApp).
- Firma digital del documento exportado (hoy la integridad se respalda en el registro de auditoría encadenado).
- El formato definitivo lo fija SENASA en los lineamientos de homologación (Res. 831/2026, art. 19): este esquema se adaptará a ese formato.
