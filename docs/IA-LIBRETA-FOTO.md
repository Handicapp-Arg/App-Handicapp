# Libreta por foto

El usuario saca una foto a la libreta sanitaria en papel, a un certificado de vacuna o a un análisis de AIE, y la app **propone** los registros sanitarios. **Nada se guarda solo**: la persona revisa cada registro (con su confianza), lo corrige o lo descarta, y recién al confirmar se crean con el alta normal de la libreta.

Quién puede usarla: propietario, establecimiento, veterinario, encargado y admin (`ROLES_LIBRETA_FOTO`, en `packages/shared/src/libreta-foto.ts` y en `backend/src/medical/medical.service.ts`). Jinete y peón no. Además hace falta acceso al caballo (la regla de siempre, `common/acceso-caballo.ts`).

## Cómo funciona

1. `GET /api/ia/estado` → `{ disponible, limite_diario, restantes_hoy }`. Sin clave configurada devuelve `{ disponible: false }` y la web y el móvil **esconden** la entrada "Cargar desde foto" (no hay errores). Con un backend viejo sin el endpoint pasa lo mismo.
2. `POST /api/horses/:id/medical/foto/leer` (multipart, campo `file`, JPG/PNG/WEBP de hasta 3,5 MB) → propuestas. No guarda nada, ni la foto. Cuenta para el límite diario aunque la lectura falle (el proveedor cobra igual).
3. `POST /api/horses/:id/medical/foto/confirmar` (multipart: `file` = la misma foto, `registros` = JSON con los registros revisados) → crea los registros en una transacción y la foto queda como documento del caballo (`horse_documents`, carpeta `handicapp/documents`). Si Cloudinary falla, los registros se cargan igual sin adjunto (`foto_guardada: false`).

Cada registro creado así queda con `medical_records.source = 'foto'` y `document_id` apuntando a la foto, y en la auditoría (`audit_events`, alta) con `changes.origen = 'foto'`, `changes.documento` y un detalle que lo explica.

### Firma

No cambia ninguna regla de `backend/src/medical`: `recorded_by` es **quien confirma**. Por eso un registro cargado por foto solo cuenta como firmado por veterinario (`matricula_verificada` en la exportación) si lo confirma un veterinario con la matrícula **aprobada**; la auditoría guarda la foto de su matrícula en ese momento. El veterinario y la matrícula que figuran en el papel van a las **notas** ("Veterinario según el documento: …"), nunca como firmante.

### Qué se propone

`backend/src/ia/lectura-libreta.ts` (puro, con tests) traduce lo leído al formulario de la app:

| Leído | Tipo en la app | Nombre |
|---|---|---|
| AIE negativo | `sanidad` (cuenta para la libreta, vence a los 60 días) | el leído, o "AIE (Anemia Infecciosa Equina)" |
| AIE **positivo** | `analisis` (NO deja la libreta al día) + aviso | ídem |
| Encefalomielitis, influenza, tétanos, rinoneumonitis, rabia, otra vacuna | `vacuna` | el leído; si no nombra la enfermedad, el canónico adelante para que la libreta la reconozca |
| Desparasitación | `desparasitacion` | ídem |
| Otro análisis / tratamiento / otro | `analisis` / `tratamiento` | el leído |

Marca y laboratorio van a "Marca", serie/lote (o el protocolo si no hay serie) a "Lote", y resultado, protocolo, veterinario y matrícula a "Notas". Fechas imposibles, del futuro o anteriores a 1990 se descartan (queda vacía y la UI obliga a completarla); un vencimiento solo se acepta si es posterior a la aplicación. Sin fecha, la confianza baja a 0,4 como máximo. Un registro mal formado se descarta sin tirar abajo los demás; si el nombre del caballo del papel no coincide con el que se está cargando, se avisa.

## Variables de entorno (backend)

| Variable | Valor | Para qué |
|---|---|---|
| `ANTHROPIC_API_KEY` | clave de la API de Anthropic | Proveedor por defecto. |
| `OPENAI_API_KEY` | clave de OpenAI | Alternativa. |
| `IA_PROVEEDOR` | `anthropic` · `openai` · `ninguno` | Opcional. Sin definir: Anthropic si está su clave, si no OpenAI. `ninguno` apaga la función. Si se pide un proveedor sin su clave, queda apagada. |
| `IA_MODELO` | p. ej. `claude-sonnet-5-5`, `gpt-5-mini` | Opcional: cambia el modelo del proveedor elegido. Por defecto `claude-opus-5-5` (Anthropic; `claude-sonnet-5-5` cuesta la mitad) y `gpt-5-mini` (OpenAI). |
| `IA_LIMITE_DIARIO` | número | Fotos por usuario por día (hora argentina). Por defecto 20. |

Sin ninguna clave, la función no aparece. No hace falta nada en la web ni en el móvil.

## Proveedores

`backend/src/ia/` — interfaz `ProveedorVision` (`proveedor-ia.ts`): solo transporta la imagen y devuelve el JSON; qué se acepta lo decide `lectura-libreta.ts`, que valida con class-validator.

- **Anthropic** (`proveedor-anthropic.ts`): `POST https://api.anthropic.com/v1/messages` con `fetch` nativo, `anthropic-version: 2023-06-01`, imagen en base64, salida estructurada (`output_config.format` con JSON Schema), `effort: low` (es transcribir, no razonar) y `fallbacks: "default"` con la beta `server-side-fallback-2026-07-01`: si el clasificador de seguridad rechaza el pedido, la API lo reintenta sola en un modelo de respaldo dentro de la misma llamada. Un rechazo final (`stop_reason: refusal`) o una respuesta cortada se informan como "no pudimos leer la foto".
- **OpenAI** (`proveedor-openai.ts`): Chat Completions con `response_format: json_schema` estricto e imagen como data URL.

En los tests el proveedor es un doble y los dos clientes HTTP reciben un `fetch` falso: **ningún test llama ni cobra**.

## Tamaño de la imagen

- **Web**: se reduce en el navegador a 1600 px de lado mayor, JPEG 0,82 (`reducirFoto`, unos cientos de KB).
- **Móvil**: sin dependencias nativas nuevas (la función va por OTA, runtime 1.0.0), así que no hay redimensionado: se usa la compresión JPEG del selector (`quality: 0.45`), que deja una foto de iPhone en ~1 MB. Si una foto supera 3,5 MB, se avisa antes de subirla. Para redimensionar de verdad haría falta `expo-image-manipulator` (requiere build nueva).
- **Backend**: rechaza más de 3,5 MB (el proveedor admite ~5 MB en base64) y formatos que no sean JPG, PNG o WEBP (HEIC no).

## Costos estimados por foto

Con `claude-opus-5-5`, el modelo por defecto (US$ 4 por millón de tokens de entrada, US$ 20 por millón de salida, precios a dic-2026):

- Entrada: la imagen (~1.600 tokens a 1.600 px; el proveedor achica las más grandes) + instrucciones y esquema (~1.000) ≈ 2.500–5.000 tokens → US$ 0,01–0,02.
- Salida: el JSON (~150 tokens por registro) + razonamiento breve con esfuerzo bajo ≈ 500–2.000 tokens → US$ 0,01–0,04.
- **Total: ~US$ 0,02 a 0,06 por foto.** Con el límite de 20 fotos por día, el peor caso es ~US$ 1,20 por usuario por día. Con `IA_MODELO=claude-sonnet-5-5` (US$ 2 / US$ 10) cuesta la mitad. Una lectura rechazada y reintentada por el respaldo puede costar algo más.
- OpenAI `gpt-5-mini` es más barato (menos de US$ 0,01 por foto); conviene verificar los precios vigentes.

El uso queda en la tabla `ia_usos` (usuario, caballo, proveedor, si salió bien y cuándo) para medirlo. No guarda la imagen ni lo leído.

## Privacidad

- La imagen **se envía al proveedor de IA** (Anthropic u OpenAI) para leerla, solo cuando la persona usa "Cargar desde foto". Puede contener datos personales (nombres, matrículas, firma). Está en la política de privacidad (`frontend/src/app/privacidad` y `mobile/components/legal/textos.ts`, sección 5 y transferencias internacionales), y la pantalla lo dice antes de elegir la foto.
- El backend **no loguea** la imagen ni la respuesta: ante un error solo el motivo técnico (p. ej. "El proveedor de IA respondió 529"). El cuerpo de los errores del proveedor no se lee.
- La foto solo se guarda (en Cloudinary, como documento del caballo) si la persona confirma registros.

## Base de datos

Migración `1764900000000-LibretaFoto` (corre antes de `synchronize`, no toca datos): `medical_records.source` (`'manual'` por defecto), `medical_records.document_id` (la FK la agrega `synchronize`, con `ON DELETE SET NULL`) y la tabla `ia_usos`.

## Archivos

- Backend: `src/ia/*` (módulo, proveedores, lectura y tests), `src/medical/libreta-foto.controller.ts`, `MedicalService.crearDesdeFoto`, `src/medical/libreta-foto.spec.ts`.
- Compartido: `packages/shared/src/libreta-foto.ts`.
- Móvil: `app/(tabs)/caballos/[id]/sanidad-foto.tsx`, `hooks/use-libreta-foto.ts`; entradas en la libreta (`sanidad.tsx`), el alta (`sanidad-nuevo.tsx`) y `certificar.tsx`.
- Web: `src/components/libreta-foto.tsx`, `src/hooks/use-libreta-foto.ts`; entradas en la libreta de la ficha del caballo y en la hoja de alta.
