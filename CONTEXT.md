# HandicApp

Gestión de caballos para quienes los tienen, los cuidan y los atienden: propietarios, caballerizas, veterinarios y el equipo operativo. Este glosario fija cómo se llama cada cosa en la UI, en el código y en las conversaciones. Solo vocabulario: nada de implementación.

## Language

### Lugares y quién manda

**Caballeriza**:
El lugar de trabajo con caballos que un usuario ve como propio: un conjunto de caballos, personas y servicios bajo una misma administración.
_Avoid_: Organización (término técnico, solo en código), establecimiento (es el rol, no el lugar), club, centro

**Establecimiento**:
El rol de plataforma de quien es dueño y administra una caballeriza. Es la persona o empresa que paga por ella.
_Avoid_: Organización, admin de la org, dueño del club

**Haras**:
Una caballeriza dedicada a la cría. Todavía sin definir en detalle; su relación con Caballeriza se decide en la Fase 4 del roadmap.
_Avoid_: Criadero, stud

### Roles

**Propietario**:
Quien es dueño de uno o más caballos y decide sobre ellos. Puede o no estar en una caballeriza.
_Avoid_: Dueño, owner, cliente

**Veterinario**:
Profesional que atiende la salud de los caballos que le asignan, en una o varias caballerizas. Solo certifica si su matrícula está aprobada.
_Avoid_: Vet (en UI), médico

**Encargado**:
La mano derecha operativa del establecimiento: supervisa el día a día, asigna jinetes y peones, edita caballos y crea eventos. No factura, no borra, no cambia la tenencia.
_Avoid_: Capataz, manager, staff

**Jinete**:
Persona invitada que solo entrena caballos asignados y registra sus montas. No ve la ficha completa.
_Avoid_: Rider, entrenador

**Peón**:
Persona invitada que solo cumple tareas diarias sobre caballos asignados. No ve la ficha completa.
_Avoid_: Cuidador, operario, empleado

### La entrada a la app

**Hoy**:
La primera pantalla de la familia de gestión: responde "¿hay algo que atender con mis caballos?" en tres segundos. Es un estado, no una lista de tareas ni una lista de caballos.
_Avoid_: Inicio, home, dashboard, resumen

**Familia de gestión**:
Los roles que entran por Hoy y ven la app completa: propietario, establecimiento, veterinario, encargado y admin.
_Avoid_: Roles altos, usuarios normales

**Modo de campo**:
La experiencia propia y reducida de jinete y peón: consigna del día y sus caballos asignados, sin ficha completa ni tablero.
_Avoid_: App simplificada, modo básico, modo peón/jinete (son instancias, no el concepto)

**Atención**:
El primer bloque de Hoy: lo que está mal y tiene nombre (una vacuna vencida, una factura sin pagar). Hasta tres caballos con nombre, el resto contado. Vacío cuando no hay nada.
_Avoid_: Alertas, pendientes, notificaciones

**Sin cargar**:
Una vacuna de la libreta que nunca se registró para ese caballo. Es información que falta, no una alarma: se muestra en gris, aparte de lo vencido.
_Avoid_: Sin datos (término técnico), vencida, faltante

**Hoy en agenda**:
El segundo bloque de Hoy: los turnos del día en orden de hora, con quién atiende y, para el veterinario, de qué caballeriza.
_Avoid_: Próximo turno, agenda de hoy

**Supervisión**:
El feed con lo que pasó hoy en la caballeriza (rutinas, fotos, montas, avisos). Lo ven el encargado, arriba de todo en su Hoy, y el establecimiento.
_Avoid_: Panel, dashboard del encargado, feed

**Vencimientos próximos**:
El bloque del veterinario en Hoy: sus caballos asignados con vacunas que vencen dentro de los próximos quince días, por fecha. Lo ya vencido no va acá sino en Atención.
_Avoid_: Por vencer (es el estado del semáforo, no el bloque), agenda sanitaria
