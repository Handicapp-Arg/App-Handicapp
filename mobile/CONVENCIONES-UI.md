# Convenciones de UI — HandicApp móvil

> Fuente única de verdad para el rediseño. Si algo no está acá, mirá cómo quedó
> `app/(auth)/login.tsx`, que es la pantalla de referencia.

## Principio

La app se sentía "de escritorio" porque estaba diseñada como una página web:
tarjetas flotantes con borde y sombra, rótulos arriba de cada campo, texto chico,
y cada pantalla resolviendo por su cuenta lo que debería ser un componente.

**La jerarquía se hace con tipografía y espacio, no con cajas.**

---

## Componentes obligatorios

Nunca escribir un `<Modal>` a mano. Existen tres, y cubren todos los casos:

| Componente | Cuándo | Import |
|---|---|---|
| `BottomSheet` | Hoja simple: un selector, una lista corta de opciones | `components/BottomSheet` |
| `ActionSheet` | Menú de acciones sobre un elemento (el menú de 3 puntos) | `components/ActionSheet` |
| `FormSheet` | Formulario: header fijo, cuerpo scrolleable, footer con botones | `components/FormSheet` |

```tsx
// Menú de acciones — reemplaza cualquier menú flotante hecho a mano.
<ActionSheet
  visible={menuAbierto}
  onClose={() => setMenuAbierto(false)}
  acciones={[
    { label: 'Editar', Icon: Pencil, onPress: editar },
    { label: 'Eliminar', Icon: Trash2, destructiva: true, onPress: borrar },
  ]}
/>

// Formulario
<FormSheet
  visible={abierto}
  onClose={cerrar}
  title="Nuevo turno"
  footer={<>...botones...</>}
>
  ...campos...
</FormSheet>
```

### Trampa al migrar un formulario

Antes el formulario vivía *dentro* del `<Modal>`, así que se destruía al cerrarse
y volvía a abrirse vacío. Con `FormSheet` el componente queda montado, así que
**hay que limpiar el estado al abrir** o el usuario encuentra lo que tipeó la vez
anterior:

```tsx
useEffect(() => {
  if (!visible) return;
  setTitulo(''); setNotas(''); setError('');
}, [visible]);
```

Y el componente pasa a recibir `visible` como prop, en vez de que el padre lo
envuelva en un `<Modal>`.

---

## Otros componentes del sistema

| Componente | Para qué |
|---|---|
| `AppImage` | **Toda** imagen remota. Nunca el `<Image>` de react-native: no cachea ni hace transición |
| `ErrorState` | Cuando una consulta falla. Distingue sin señal de error de servidor, y ofrece reintentar |
| `EmptyState` | Cuando no hay datos: ícono Lucide (componente, no nombre), título corto, una línea y acción opcional solo si el rol puede. `compact` dentro de listas o tarjetas. Nunca texto suelto ni fila gris. **No** usarlo si la consulta falló — para eso está `ErrorState` (que se dibuja con él) |
| `Skeleton` / `ListRowSkeleton` / `EventRowSkeleton` | Mientras carga. Preferir siempre al `ActivityIndicator` suelto |
| `Avatar` | Foto o inicial de una persona |

Orden correcto de estados en una lista:

```tsx
{isError && items.length === 0 ? <ErrorState onRetry={refetch} />
  : isLoading ? <Skeleton />
  : items.length === 0 ? <EmptyState ... />
  : <FlatList ... />}
```

El error va **antes** que el vacío: si la consulta falló, decir "no hay caballos"
es mentira.

---

## Arquitectura de la información nativa (ley del 03/09)

La estructura de cada sección debe ser la de una app nativa, no la de una web
adaptada. Canon aprobado: la ficha del caballo (`caballos/[id]/`).

1. **Resumen + push, nunca tabs internos.** Una pantalla con más de 2-3 temas
   se parte: la principal RESUME (lo vital, las alertas, un dato hero) y cada
   tema profundo es una pantalla propia que se abre con push y se vuelve con
   el gesto del borde. Prohibidos los tab bars internos dentro de una pantalla.
2. **Hojas (FormSheet/BottomSheet) solo para acciones rápidas**: hasta ~4
   campos o una decisión puntual (un turno, un peso, confirmar algo). Un
   formulario largo o multi-paso es una PANTALLA COMPLETA pusheada con su
   header y su botón de guardar.
3. **La pantalla principal de una sección responde en un vistazo** "¿está todo
   bien? ¿qué hay de nuevo? ¿qué puedo hacer?" — lo demás se navega.
4. Toda pantalla pusheada usa `ScreenHeader` con back y el contexto como
   subtitle (ej: "Sanidad" / subtítulo "Malbec").

## El fondo es el lienzo (ley del 02/09 — la más importante)

**Prohibido "caja dentro de caja".** El feedback textual del dueño tras recorrer
la app: "muchos componentes dentro de componentes, eso no es nativo en móvil".
Las dos pantallas que aprobó como canon son **login** y **Más**: el contenido
vive DIRECTO sobre `c.bg`, las secciones se separan con título + aire, no con
envoltorios.

- **Se aplana** (pierde su fondo de tarjeta y vive sobre el bg): envoltorios de
  sección, formularios, filas de configuración/listas, grids de info, paneles
  que solo agrupan. La fila estilo Más (ícono + texto + chevron, minHeight 52,
  sin divisores) es el patrón para listas de opciones.
- **Conserva superficie** (`c.surface` + sombra sutil): solo lo que ES una
  tarjeta de contenido real y autónomo — posts del muro, tarjetas foto de
  caballos, turnos del carrusel del Inicio, un "hero" de dato (total del mes).
  Regla práctica: si adentro tiene más de un tema, no es tarjeta, es sección.
- Inputs conservan su relleno (`#f2f0eb` claro / surfaceAlt oscuro) — el campo
  es un control, no una caja.
- Al aplanar, revisar que la jerarquía no se pierda: títulos de sección con
  peso, aire generoso entre grupos (space[6]+), y dentro del grupo compacto.

## Sin bordes (regla nueva, 01/09)

**Las tarjetas y superficies NO llevan borde.** El borde gris alrededor de cada
caja era lo que hacía ver la app como un wireframe ("app de mentira"). La
jerarquía se logra como en Instagram/Airbnb:

- **Claro**: tarjeta blanca sobre fondo `c.bg` (#f9fafb) + sombra apenas
  perceptible (opacity 0.05, radius 8). Ya está en `card.base/padded/overflow`
  de `styles/common.ts` — usarlos.
- **Oscuro**: sin sombra (no se ve); alcanza el contraste `c.surface` sobre `c.bg`.
- **Inputs**: rellenos (`#f1f2f4` en claro, `surfaceAlt` en oscuro), sin borde
  visible; el foco pinta el borde en `c.brand` (el borde transparente de 1.5 ya
  reserva el espacio — no hay salto).
- **Separadores dentro de una lista** (filas de un menú, celdas): un hairline
  `c.border` está bien — eso es nativo de iOS. Lo prohibido es el borde
  ALREDEDOR de tarjetas y cajas.
- Excepciones legítimas: el borde de foco, bordes semánticos de alerta
  (`errorBox`), y anillos de avatar.

Al tocar una pantalla: borrar `borderWidth`/`borderColor` de tarjetas propias y
reemplazar por `...card.base` o el patrón de sombra de arriba.

## Medidas

Todo sale de `styles/tokens.ts`. Nunca números sueltos.

```ts
text  = { xs: 12, sm: 14, base: 16, md: 17, lg: 22, xl: 26, '2xl': 30, display: 34 }
touch = { min: 44, field: 56, button: 56 }
```

- **Cuerpo de texto: `text.md` (17).** Es la base de iOS. `text.sm` (14) es para
  metadatos y rótulos secundarios, no para contenido.
- **Títulos de pantalla: `text.xl` o `display`**, peso 700-800, `letterSpacing: -0.5`.
- **Campos y botones: 56 de alto** (`touch.field`). Nada táctil por debajo de 44.
- Los estilos compartidos de `styles/common.ts` (`input.base`, `button.primary`)
  ya tienen estas medidas: usarlos en vez de redefinir.

## Campos de formulario

- **Sin rótulo arriba.** El `placeholder` describe el campo.
- El campo enfocado se marca con borde `c.brand` (ver `input.focused`).
- Encadenar: `returnKeyType="next"` + `onSubmitEditing` que enfoca el siguiente,
  y `"go"` en el último para enviar.
- `textContentType` siempre (`emailAddress`, `password`, `newPassword`, `name`):
  es lo que hace que el llavero de iOS ofrezca autocompletar.
- El contenedor scrolleable lleva `automaticallyAdjustKeyboardInsets`,
  `keyboardShouldPersistTaps="handled"` y `keyboardDismissMode="interactive"`.

## Formularios y teclado (ley del 29/08)

Los formularios donde se tipea se rompen con el teclado dentro de las hojas.
Regla única:

- **Formulario con 3+ campos de texto o tipeo largo = PANTALLA EMPUJADA.**
  Patrón canónico: `app/(tabs)/agenda/nuevo.tsx` (con `components/FormularioTurno.tsx`)
  y `app/(tabs)/caballos/[id]/sanidad-nuevo.tsx` (con `components/sanidad/FormularioSanitario.tsx`)
  — `ScreenHeader showBack`, `ScrollView` con `automaticallyAdjustKeyboardInsets`
  + `keyboardShouldPersistTaps="handled"` + `keyboardDismissMode="interactive"`,
  placeholders en vez de labels, `ActionSheet` para selección,
  guardia `beforeRemove` si el form está sucio, y un solo CTA cuero abajo
  (`paddingBottom: insets.bottom + space[4]`). Nada de botón Cancelar: el back
  del header ya cancela. El navbar se oculta solo.
- **Las hojas quedan para elegir opciones, confirmar, o formularios de 1-2
  campos cortos** (un peso, un motivo de rechazo, un comentario). Si la hoja es
  un `BottomSheet` con input, DEBE llevar `avoidKeyboard`; el `FormSheet` ya
  trae `KeyboardAvoidingView` de fábrica.
- Otros ejemplos ya convertidos: `caballos/nuevo`, `caballos/[id]/editar`,
  `caballos/[id]/sanidad-nuevo`, `caballos/[id]/evento-nuevo`,
  `perfil/editar`, `perfil/contrasena`.

## Animación

- **Sin rebote.** `Easing.out(Easing.cubic)` a 280ms para entrar, 200ms para salir.
  Nada de `springify()`: el rebote se lee como salto.
- Entradas de lista escalonadas con `FadeInDown` y un retraso máximo acotado
  (`Math.min(index, 8) * 45`), para que el ítem 40 no espere dos segundos.
- Respetar siempre `prefers-reduced-motion` cuando se agregue movimiento nuevo.

## Táctil

- `haptic.selection()` al elegir algo, `haptic.light()` al confirmar,
  `haptic.error()` cuando falla, `haptic.success()` cuando sale bien.
- Botones de ícono: `hitSlop` de al menos 8.

## Accesibilidad

**Todo botón que sea solo un ícono necesita etiqueta**, o VoiceOver lo lee como
"botón" y nada más:

```tsx
<Pressable
  accessibilityRole="button"
  accessibilityLabel="Eliminar turno"
  hitSlop={8}
>
```

- `accessibilityRole` en botones, links, encabezados e imágenes informativas.
- Las imágenes decorativas van con `accessibilityElementsHidden`.
- Un estado que cambia (me gusta / sin me gusta) cambia también su etiqueta.

## Área segura (status bar / notch / home indicator)

El síntoma que no queremos repetir: contenido metido debajo de la hora/batería
en algunas pantallas, y en otras un hueco enorme arriba. Pasa cuando dos capas
aplican el inset superior a la vez, o ninguna lo hace. Regla única:

**El inset superior (`insets.top`) se aplica UNA sola vez, en el contenedor raíz
de la pantalla — nunca en dos lugares a la vez.**

1. **Pantalla con `ScreenHeader` `scrollable`** (el header vive dentro de un
   `ScrollView`/`FlatList` como `ListHeaderComponent`, o arriba de un scroll):
   el contenedor raíz lleva `paddingTop: insets.top` y `ScreenHeader` **no**
   agrega nada (por eso existe la prop `scrollable`: le dice al header "el
   padre ya puso el aire de arriba").
   ```tsx
   <View style={[s.root, { paddingTop: insets.top }]}>
     <ScrollView>
       <ScreenHeader scrollable title="..." />
       ...
     </ScrollView>
   </View>
   ```
2. **Pantalla con `ScreenHeader` fijo (sin `scrollable`)**: el header se
   encarga solo de su propio `insets.top + space[3]`. El contenedor raíz
   **no** debe sumarle padding de nuevo.
   ```tsx
   <View style={s.root}>
     <ScreenHeader title="..." />
     <ScrollView>...</ScrollView>
   </View>
   ```
3. **Pantalla con encabezado propio (sin `ScreenHeader`)**: el contenedor
   raíz aplica `paddingTop: insets.top` y el header a mano se dibuja adentro,
   como cualquier otro contenido — no le agrega su propio inset.
4. **Pantallas full-bleed a propósito** (hero con imagen de fondo como
   `caballos/[id]`, o cámara de pantalla completa como `escanear`): el
   contenido SÍ va por debajo de la barra de estado — es el diseño. Lo que
   tiene que respetar el inset son los elementos flotantes (botón atrás, menú,
   cerrar): `top: insets.top + space[3]`, nunca `top: 0`.

Ante la duda de cuál de los tres aplica: mirá si `ScreenHeader` recibe
`scrollable`. Si lo recibe, el padre pone el aire. Si no lo recibe, el header
ya lo puso él. Sumar los dos es el bug de "hueco enorme"; no poner ninguno es
el bug de "tapado por la hora".

### Borde inferior

La barra de tabs flota SOBRE el contenido (mide `64 + 10 + insets.bottom`, ver
`lib/barra.ts`), así que toda pantalla donde la barra se ve (raíces de pestaña
y las que se abren desde "Más") reserva abajo `usePieConBarra()` en el
`contentContainerStyle` de su lista o scroll. Nunca un número fijo: 120 o 140
sin el inset dejaban el último ítem tapado en el iPhone. Las pantallas que NO viven
dentro de `(tabs)` (`peon/`, `jinete/`, formularios con footer fijo) sí deben
sumar `insets.bottom` explícitamente en el contenedor con el botón/footer,
para no quedar debajo del indicador de gestos del iPhone:
```tsx
<View style={[s.footer, { paddingBottom: insets.bottom + space[4] }]}>
```

## Color

- El cuero (`c.brand`) es **acento puntual**: el botón principal, el campo
  enfocado, un valor destacado. No se pinta media pantalla con él.
- Los grises, bordes y superficies salen del theme (`c.text`, `c.textMuted`,
  `c.textFaint`, `c.border`, `c.surface`, `c.surfaceAlt`).
- Semánticos: `c.danger`, `c.success`, `c.warning`, `c.info`. Nunca un hex suelto.
- **Todo tiene que verse bien en claro y en oscuro.** Nada de colores literales
  que solo funcionen en uno de los dos.

---

## Fechas

Ninguna pantalla formatea una fecha a mano. Nada de `toLocaleDateString`,
`toLocaleString`, `toLocaleTimeString`, `Intl.DateTimeFormat` ni concatenar
un ISO — eso es lo que hace ver la app "de desarrollador" ("2026-09-01",
"01/09/2026 14:30"). Las apps consolidadas (Uber, YPF, Airbnb) siempre
humanizan: "Hoy 14:30", "Mañana", "vie 5 sep", "hace 2 días".

Toda fecha de cara al usuario sale de `lib/fechas.ts`:

| Helper | Uso | Ejemplo |
|---|---|---|
| `fechaHumana(iso)` | Fecha sola, sin hora | "Hoy" / "Mañana" / "Ayer" / "vie 5 sep" |
| `fechaHoraHumana(iso)` | Fecha + hora | "Hoy 14:30" / "vie 5 sep, 14:30" |
| `hace(iso)` | Tiempo relativo (timelines, comentarios) | "hace 5 minutos" |
| `vence(iso)` | Vencimientos (vacunas, libreta sanitaria) | "Vence en 12 días" / "Vencida hace 3 días" |

Los cuatro devuelven `''` ante una fecha inválida (nunca "Invalid Date") y
aceptan tanto `"2026-09-01"` (fecha sola) como un timestamp ISO completo —
el helper internamente ancla la fecha sola al mediodía local para no
correrse un día por huso horario, así que ya no hace falta escribir
`+ 'T12:00:00'` a mano en cada pantalla.

Esto es solo para **presentación**. El valor que viaja al backend o a un
`<DatePicker>`/input sigue siendo el ISO crudo tal cual — no tocar esos.

---

## Antes de dar algo por terminado

1. `npx tsc --noEmit` en 0.
2. Ningún `<Modal>` nuevo.
3. Ningún `<Image>` de react-native para contenido remoto.
4. Ningún número mágico donde hay un token.
5. Probado mentalmente en claro y oscuro.
6. Ninguna fecha cruda — pasa por `lib/fechas.ts`.

---

# Campo abierto 2026

Lo de arriba sigue valiendo. Esto es lo que se agregó al cerrar el rediseño en
el lienzo, y manda sobre cualquier criterio anterior que lo contradiga.

## La regla de color

| Rol | Token | Qué es |
|---|---|---|
| Superficie | `c.bg` (crema) | El fondo de la pantalla |
| Tarjeta | `c.surface` (blanco) | Lo que flota sobre el crema |
| Campo | `c.surfaceAlt` | Inputs y botones secundarios |
| **Acción** | `c.brand` (verde) | El botón principal, el foco, el dato confirmado |

**El verde es la acción, nunca el relleno.** Aparece poco y por eso se nota.
Pintar de color cada tarjeta es exactamente lo que hacía ver la app genérica.
El negro (`c.text`) se usa para superficies invertidas: la barra de abajo, el
botón `+`, el chip seleccionado, el aviso.

Nunca escribir un hexadecimal en una pantalla. Si falta un color, se agrega al
theme, no al `StyleSheet`.

## Las seis reglas de movimiento

1. **La barra de abajo** — la píldora viaja, no parpadea. Ya resuelto en `app/(tabs)/_layout.tsx`.
2. **Entrar a una pantalla** — empuja desde la derecha, el gesto del borde la devuelve. Ya resuelto en el Stack raíz; no lo toques.
3. **Mientras carga** — `Skeleton` con brillo, nunca un spinner centrado, y **con la misma silueta que el contenido real** o al cargar salta todo de lugar.
4. **Al tocar** — `PressableScale` (se hunde al 94%) + `haptic`. Una tarjeta o una acción principal no van con `TouchableOpacity`.
5. **Después de guardar** — `toast.success('...')`. Sube desde abajo y admite `{ label: 'Deshacer', onPress }`.
6. **Las listas** — `entering={entradaFila(index)}` de `styles/motion`. Nunca copiar la fórmula del stagger a mano.

Duraciones: `duration.fast` (120, responde al dedo), `duration.base` (200, sale),
`duration.enter` (280, entra). Curvas: `easing.outQuart` por defecto.
**Sin rebote**: nada de `withSpring` en press ni en hojas.

## La tipografía (ley del 21/09)

**Ninguna pantalla declara `fontFamily`.** La app entera es Inter y eso se
resuelve UNA sola vez en `styles/fuente-global.ts`, que `app/_layout.tsx` llama
antes de todo: envuelve `Text` y `TextInput` de `react-native` y les pone la
variante de Inter que corresponde al `fontWeight` declarado.

Por qué existía el problema: React Native no tiene "fuente de la app". Si un
estilo no dice `fontFamily`, iOS usa San Francisco y Android usa Roboto. Como
casi ninguna pantalla la declaraba, en Android convivían títulos en Inter con
títulos en Roboto y se veía como dos apps pegadas.

Reglas prácticas:

- Se escribe **solo `fontWeight`** (siempre desde `weight` de tokens). La
  familia la pone el envoltorio: `weight.semibold` → `Inter_600SemiBold`.
- Inter viene en cinco archivos y cada uno se registra con su propio nombre de
  familia, así que **fijar la familia "Inter" y dejar que el peso haga la
  negrita da negrita falsa en Android**. Por eso el mapeo peso → variante.
- Declarar `fontFamily` a mano sigue funcionando y **gana** sobre el
  envoltorio, pero solo se justifica cuando se quiere una variante distinta del
  peso declarado (quedan un puñado de casos así). Si familia y peso coinciden,
  el `fontFamily` sobra: borralo.
- Un `<Text>` adentro de otro `<Text>` sin peso propio sigue heredando la
  tipografía del padre (el envoltorio no lo pisa).
- El tope de escalado por accesibilidad (1.35x) también lo pone ese envoltorio:
  `Text.defaultProps` ya no sirve, React 19 lo ignora en componentes de función.

## Las medidas

Radios semánticos de `styles/tokens`: `radius.card` (22), `radius.field` (18),
`radius.button` (20), `radius.thumb` (16), `radius.sheet` (28). Un radio 12 en
una tarjeta se lee viejo aunque todo lo demás esté bien.

Sombras: `shadow.sm/md/lg`, largas y suaves, teñidas con la tinta de la marca.
En oscuro NO se pintan: la jerarquía la da el contraste de `surface` sobre `bg`.

## La regla de la tarjeta

Una tarjeta muestra **un dato hero** y nada más. Si tiene cuatro números del
mismo tamaño, no es una tarjeta: es una tabla, y hay que elegir cuál importa.

## Encabezados

`ScreenHeader` es el estándar para todo lo que se empuja: formularios, detalles
y subpantallas. Se le pasa `scrollable` siempre que el contenido scrollee (el
safe-area lo aplica el scroll).

Los **índices de las pestañas** llevan encabezado propio con título grande y los
botones cuadrados de 46 al costado: Inicio (saludo + campana), Caballos, Agenda
y Eventos. No es una excepción por pantalla sino la regla de la barra: lo que se
alcanza desde abajo se presenta con título grande, lo que se empuja lleva el
chevron de volver. El mundo de auth y el hero de foto de la ficha son los otros
dos encabezados propios.

El botón cuadrado de la esquina es **negro** (`c.text`), no verde: navegar o
crear desde un índice no es la acción principal de esa pantalla.

Si una pantalla de carga usa `ScreenHeader` y la cargada usa un hero propio, hay
un salto visual: el esqueleto tiene que tener la misma forma que el resultado.

## Lo que hace que la app se sienta lenta

Aprendido a los golpes después del rediseño: la app se trababa al navegar y
ninguna de estas cosas la ve el typecheck.

**`entering` nunca dentro de una lista.** Una `FlatList` destruye y recrea sus
celdas mientras scrolleás, así que la animación de entrada se vuelve a disparar
sobre vistas recicladas y se acumulan decenas. Anima la lista entera con
`entradaLista()` y dejá las celdas quietas. `entradaFila(i)` es para bloques
fijos de una pantalla.

**Nada de `entering` compitiendo con la transición del stack.** La pantalla ya
entra deslizándose durante 280 ms; sumarle cinco animaciones internas no la hace
más viva, la hace pesada.

**Nada caro dentro de una fila de lista.** Una hoja (`BottomSheet`,
`ActionSheet`), un reproductor de video o un detector de gestos montados por
fila se multiplican por la cantidad de filas. Una hoja cerrada igual corre sus
hooks: cinco valores animados y un gesto por fila. Va UNA sola hoja a nivel de
la lista, con el id de la fila abierta como estado.

**`React.memo` en la fila y `useCallback` en el `renderItem`.** Sin eso, tipear
una letra en un buscador re-renderiza todas las celdas montadas.

**No `removeClippedSubviews` en iOS.** React Native lo documenta como propenso a
dejar contenido en blanco. El reciclado de iOS ya alcanza.

**Cuidado con abrir una pantalla y disparar diez consultas.** Cada una que
vuelve redibuja el árbol entero mientras la pantalla está entrando. Lo que se ve
arriba se pide enseguida; el resto, después de la transición.
