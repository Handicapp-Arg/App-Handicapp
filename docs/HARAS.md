# Haras: cría y módulo reproductivo

Un **haras** es una caballeriza dedicada a la cría. Este documento fija cómo
entra en HandicApp, qué datos guarda, quién ve qué y cómo se ve en la app.
Vocabulario: ver `CONTEXT.md` (Caballeriza, Establecimiento, Haras).

## Decisiones

1. **Haras = organización con tipo, no un rol nuevo.** `organizations.org_type`
   vale `'caballeriza'` (todas las existentes, por defecto) o `'haras'`. Un haras
   reusa todo lo de una caballeriza: miembros, código para unirse, encargado,
   peón, veterinario, pensión y facturación. El dueño sigue teniendo rol de
   plataforma `establecimiento`; lo que cambia es el tipo de su organización.
   - Se elige al registrarse como establecimiento ("Soy un haras",
     `org_type` en `POST /auth/register`), en el alta del superadmin y después
     en la organización (`PATCH /organizations/:id`, solo su admin).
   - Pasar a haras o volver a caballeriza no borra nada.
   - Impacto en permisos y menús: ninguno para lo existente. Lo nuevo
     (Reproducción) se habilita por `org_type`, no por rol.
   - Los cobros están apagados en v1: el haras no muestra planes ni pagos. El
     plan `haras` de la tabla `plans` queda para cuando se prendan
     (`PlansService.getPlanForOrg` todavía resuelve por plan de organización).
2. **Los datos reproductivos viven en tablas propias**, no en `horses`: el
   dato es del haras, no de la identidad del caballo.
3. **El potrillo es un caballo más.** Al registrar un nacimiento vivo se crea
   el caballo (dueño = dueño de la yegua), con madre y padre enlazados en el
   pedigrí existente y su libreta vacía. No pasa por el límite de caballos del
   plan: un nacimiento no se frena.
4. **Las fechas son días calendario** (`YYYY-MM-DD`, hora argentina), como la
   libreta sanitaria. Nada se carga en el futuro.

## Modelo de datos

Migración `backend/src/migrations/1764850000000-HarasReproduccion.ts`
(reversible; corre antes de `synchronize` y crea tablas e índices con los
nombres de las entidades, así `synchronize` solo agrega las claves foráneas).
Entidades en `backend/src/reproduccion/entidades.ts`.

| Tabla | Qué es | Claves |
|---|---|---|
| `organizations.org_type` | caballeriza o haras | default `'caballeriza'` |
| `reproductive_profiles` | plantel: padrillo, yegua madre o receptora | un perfil por caballo; padrillo: disponible para servicios, precio informativo (ARS/USD) |
| `breeding_seasons` | temporadas que carga el haras | si no hay, vale 1-sep a 31-ene |
| `reproductive_services` | servicio (cubrición) | yegua, padrillo propio (`stallion_id`) o de afuera (`stallion_name`), fecha, tipo, receptora (solo transferencia), veterinario, estado derivado, turnos de agenda creados |
| `pregnancy_checks` | control de preñez (ecografía) | resultado, embriones (2 = mellizos), latido, veterinario |
| `foalings` | parto | resultado, sexo, pelaje, potrillo creado (`foal_id`) |

Tipos de servicio: monta natural, inseminación con semen fresco, refrigerado
o congelado, transferencia embrionaria (con receptora). Resultados de control:
preñada, vacía, dudosa, reabsorción. Parto: vivo, muerto, aborto.

## Las cuentas del ciclo (`backend/src/reproduccion/ciclo.ts`)

- **Controles sugeridos**: día 15 (ventana 14-16, preñez y mellizos), día 28
  (25-30, latido) y día 45 (45-60, confirmación). Un control real cerca de la
  ventana lo da por hecho. Al registrar el servicio se agendan los que no
  pasaron (turnos de tipo veterinario); al hacerse, quedan completados; si la
  yegua da vacía o reabsorbe, los pendientes se borran.
- **Gestación**: fecha probable de parto = servicio + 340 días, ventana normal
  320 a 360. Al confirmarse la preñez se agenda la fecha probable de parto.
- **Estado del servicio**: manda el parto; si no hay, el último control
  (servida, en control, preñada, vacía, reabsorción, parida, muerto, aborto).
- **Estado de la yegua** (por su último ciclo como gestante; en una
  transferencia gesta la receptora): sin servicio, servida, preñada, próxima a
  parir (30 días o menos), con cría al pie (90 días desde el parto), vacía.
- **Temporada**: la cargada que contiene el día; si no, 1-sep a 31-ene.
  Resumen: servicios, yeguas servidas, preñeces confirmadas, tasa de preñez
  (preñadas sobre yeguas con diagnóstico) y nacimientos.

## Quién ve qué (`backend/src/reproduccion/permisos.ts`)

Primero rige la regla única de acceso al caballo (`common/acceso-caballo.ts`).
Encima:

| Quién | Nivel | Puede |
|---|---|---|
| Admin de la plataforma | gestión | todo |
| Dueño, admin, staff o encargado de un **haras** | gestión | arma el plantel, carga, edita y borra servicios, controles y partos de los caballos de su haras, configura temporadas |
| Veterinario con el caballo asignado | carga | carga servicios, controles y partos; certifica; edita o borra lo suyo. Lo que carga con matrícula aprobada queda certificado |
| Dueño de la yegua (cliente en pensión), copropietario | lectura | ve todo el proceso de SU yegua y recibe los avisos |
| Gestor de una caballeriza que no es haras | lectura | ve, no carga |
| Jinete y peón | nada | no ven reproducción aunque tengan el caballo asignado |

Otro propietario (aunque sea cliente del mismo haras) no ve la yegua ajena.
Pruebas: `permisos.spec.ts`, `reproduccion.service.spec.ts`.

## Avisos

- Puntuales (tipo `reproduccion`) al dueño de la yegua y al dueño del haras
  (nunca a quien cargó): servicio registrado, resultado de cada control,
  nacimiento (con el potrillo enlazado) o pérdida.
- Diarios a las 8:30 (`reproduccion-avisos.service.ts`), uno por ciclo y tema,
  que se actualiza: control que toca o que se pasó de su ventana, y parto a 30
  y a 7 días de la fecha probable.

## API (`/api/reproduccion`)

| Método | Ruta | Qué |
|---|---|---|
| GET | `/acceso` | si ve la sección, si carga, qué haras administra |
| GET | `/resumen?organization_id=` | el Hoy del haras |
| GET | `/plantel?organization_id=` | padrillos, yeguas y receptoras con su estado |
| POST · PATCH · DELETE | `/plantel`, `/plantel/:id` | armar el plantel (gestión) |
| GET | `/caballos/:horseId` | ficha reproductiva: perfil, estado, ciclos, servicios del padrillo |
| GET · POST | `/servicios` | servicios visibles (por defecto, de la temporada) · nuevo servicio |
| GET · PATCH · DELETE | `/servicios/:id` | un ciclo completo |
| POST | `/servicios/:id/controles` | nuevo control |
| DELETE | `/controles/:id` | borrar control |
| POST | `/servicios/:id/parto` | parto (crea el potrillo si nació vivo) |
| DELETE | `/partos/:id` | borrar parto (el potrillo queda) |
| POST | `/servicios/:id/certificar`, `/controles/:id/certificar`, `/partos/:id/certificar` | certificar (veterinario con matrícula aprobada) |
| GET · PUT · DELETE | `/organizaciones/:orgId/temporadas[/:id]` | temporadas del haras |

Tipos de respuesta y textos para la UI: `packages/shared/src/reproduccion.ts`.

## Pantallas

Móvil y web en paridad, con la línea visual de la app (listas agrupadas,
íconos Lucide, verde haras, sin marrón, EmptyState en los vacíos):

- **Hoy** del haras: servicios de hoy, controles (vencidos, de hoy y de la
  semana), yeguas próximas a parir, últimos nacimientos y la temporada en
  números.
- **Reproducción** (sección propia): plantel agrupado (Padrillos, Yeguas,
  Receptoras) con el estado de cada yegua; la ve el haras, el veterinario con
  yeguas asignadas y el dueño de una yegua en servicio.
- **Ficha de yegua**: línea de tiempo del ciclo (servicio → controles →
  gestación → parto → potrillo). **Ficha de padrillo**: sus servicios de la
  temporada. En la ficha del caballo, pestaña "Reproducción" si está en el
  plantel o tiene servicios.
- **Alta rápida** desde el "+": Servicio, Control, Parto (si el rol carga).
- Registro: "Soy un haras". Organización: cambiar el tipo.

## Demo local

`backend/src/reproduccion/haras-demo.seed.ts` (solo en desarrollo, con el seed
de usuarios): `haras@handicapp.com` / `handicapp2026`, Haras La Esperanza con
Lord Pampa (padrillo), Bruma (parió a Cometa y está recién servida), Aurora
(próxima a parir) y Brisa (de María, `propietario2@`, preñada con semen de
afuera). El veterinario de prueba atiende las tres yeguas.

## Preguntas abiertas para validar con un haras real

- Tipos de servicio: ¿alcanzan los cinco? ¿hace falta distinguir
  inseminación a tiempo fijo, ICSI, o registrar las dosis de semen?
- Controles: ¿los días 15, 28 y 45 son los que usan? ¿agregar controles de
  ovulación/folículos (palpación previa al servicio) y celos?
- Gestación: ¿340 días sirve para todas las razas (SPC, criollo, polo,
  cuarto de milla)?
- Stud Book / asociaciones de raza: ¿denuncia de servicio y de nacimiento
  (plazos, formularios) desde la app? ¿Exportar el certificado de servicio?
- Venta de servicios de padrillos a terceros: ¿contrato de servicio, "preñez
  garantizada / vientre lleno", cobro por la app cuando se prendan los cobros?
- ¿El potrillo nace a nombre del dueño de la yegua siempre, o a veces queda
  del haras (por ejemplo, en arrendamiento de vientre)?
