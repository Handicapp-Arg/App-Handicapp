---
status: accepted
date: 2026-09-23
---

# Dos familias de entrada al móvil, con un Hoy fijo cuyo contenido cambia por rol

Siete roles usan la app y sus necesidades al abrirla no se parecen: quien gestiona quiere saber si hay algo que atender, quien está en el campo quiere registrar lo que hizo. Decidimos que hay exactamente **dos familias de entrada**: la **familia de gestión** (propietario, establecimiento, veterinario, encargado y admin) entra a **Hoy**, un tablero de estado con barra de tabs fija (Hoy, Caballos, Agenda, Más) cuyo contenido se compone por rol; y el **modo de campo** (jinete y peón) entra a su experiencia reducida, fuera de los tabs. No hay un home por rol ni un home único con todo apagado y prendido.

## Considered Options

- **Un home único con bloques por rol.** Rechazado: obliga a que el peón vea un tablero que no le sirve y contradice la decisión de julio de que jinete y peón no ven la ficha completa.
- **Un home por rol, cada uno con su layout.** Rechazado: multiplica el trabajo por siete y hace que cambiar de rol o de caballeriza sea reaprender la app.
- **Tabs distintos por rol** (por ejemplo Supervisión como tab del encargado). Rechazado: los tabs fijos son el ancla de la app; lo propio de cada rol vive como bloque dentro de Hoy y como ítems en Más.

## Consequences

- Hoy es un **estado**, no una lista de tareas ni de caballos: tres bloques máximo (Atención, Hoy en agenda, bloque del rol), sin muro.
- El bloque del rol: Supervisión para encargado y establecimiento (arriba de todo en el encargado), vencimientos próximos de sus asignados para el veterinario, nada para el propietario. El veterinario ve su agenda del día por hora, con chip de caballeriza.
- Tocar una fila con nombre en Atención abre la libreta de ese caballo; tocar una fila contada abre el listado filtrado por "necesita atención".
- La regla de escala es única: hasta 3 caballos con nombre y el resto contado ("y 4 más"), para todos los roles.
- "Sin cargar" (vacuna nunca registrada) aparece en Atención aparte y en gris: es información que falta, no una alarma.
- El admin entra a Hoy como un propietario más; el superadmin sigue siendo solo web.
- El modo de campo recibe del rediseño solo la base (tokens, tipografía, colores del theme); layout, botones grandes y emojis se mantienen.
