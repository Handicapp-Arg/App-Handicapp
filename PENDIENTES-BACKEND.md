# Pendientes de backend que frenan el diseño

Lista viva de cosas que el diseño ya pide y el servidor todavía no puede dar.
Salieron de implementar el rediseño "Campo abierto 2026" en el móvil: en cada
caso se prefirió **omitir** antes que inventar un dato o dejarlo hardcodeado.

Cada entrada dice qué falta, dónde se nota y qué habría que tocar.

---

## Agenda

Resuelto en la tanda del 22/09 (backend + móvil) y, el 23/09, también en web:

- **Editar un turno**: `UpdateAppointmentDto`, `AgendaService.update()`,
  `PATCH /agenda/:id`, `useUpdateAppointment` y pantalla de edición en móvil y web.
- **Anticipación del aviso**: columna `remind_hours_before`; el cron corre cada
  10 minutos y avisa dentro de la ventana de cada turno (null = no avisar).
- **Quién atiende**: campo `professional` (texto libre). La fila muestra
  "Malbec · Dr. García".

---

## Lista de caballos

### Semáforo sanitario
Resuelto y unificado el 23/09: la lógica (enfermedades, vigencias, semáforo,
"vencida" vs "nunca se cargó") vive en `packages/shared/src/sanidad.ts` y la
usan móvil, web, listado, libreta, PDF y reportes. El backend tiene una copia
literal en `backend/src/medical/health-status.ts` custodiada por un test.
**Falta subirlo al VPS.**

---

## Facturación

- **Vencimiento y emisor de la factura.** La maqueta muestra "vence en 9 días" y
  el nombre de la caballeriza; `Bill` no trae ninguno de los dos.
- **Descargar el PDF** de una factura: el endpoint ya existe (`GET /billing/:id/pdf`),
  falta usarlo en web y móvil.
- **Foto del caballo por ítem**: `BillItem` no la trae.

---

## Directorio

- **Distancia y filtros** ("cerca mío", "con lugar"). `/auth/directorio` devuelve
  solo `{ id, name, horse_count }`.

---

## Reportes

- **Comparativo contra el año anterior** y **exportar el reporte**: no existen.
- El gasto por caballo sale de `/dashboard`, porque `/reports/summary` no lo
  desglosa (lo calcula y lo descarta).

---

## Muro

- **Audiencia del post** ("quién lo ve") y **guardarlo también en el historial
  del caballo**: el alta de publicación no acepta ninguno de los dos.
- **Miniatura del video**: sin `video_thumbnail_url`, la publicación muestra una
  caja con botón de play hasta que se toca.

---

## Caballo

- ~~Editar disciplina, sexo y pelaje~~: resuelto el 22/09 en móvil.
- ~~Hora por tarea de la rutina~~: resuelto en el cierre v1 (dic-2026): `task_log`
  guarda quién tildó cada tarea y a qué hora (`PUT /horses/:id/routines/:date/tasks/:task`).
- **Foto del certificado sanitario**: el alta de registro médico no sube archivos.

---

## Perfil y plan

- **Foto de perfil**: se puede cambiar el color del avatar, no subir una imagen.
- **Medio de pago guardado** y **cancelar la suscripción**: no hay endpoint.
- **Preferencias de aviso por push y correo** por usuario: solo existe
  `whatsapp_opt_in`. La configuración de notificaciones que sí existe es de admin.

---

## Además, sin backend de por medio

- **Ícono de la pestaña Caballos**: hoy es una casa. Alejo va a pasar uno propio.
- **Splash e ícono de la app**: ya corregidos en el código, pero se compilan
  dentro de la app — se ven recién en una build nueva.
- **Maqueta M-Unirme**: dibuja 6 casillas para el código y el backend genera 8.
  Hay que corregir el lienzo, no el código.
