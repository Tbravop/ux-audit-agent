# Micro-interacciones, Transiciones de Alto Oficio y Motion Craft

Base técnica autocontenida que integra el catálogo de **20 Transiciones de Alto Oficio** con el **Contrato de Ingeniería Motion**, la **Tabla de 8 Estados Interactivos** y los requisitos irrenunciables de rendimiento (`60 fps` en GPU) y accesibilidad (`prefers-reduced-motion` y paridad de teclado).

---

## 1. Principios de Ingeniería Motion (Anti-Slop y Disciplina)

1. **Toda animación tiene un trabajo o se elimina (*Motion has a job or it is cut*):** cada transición debe aclarar causalidad espacial, guiar la mirada, suavizar latencia percibida o confirmar un cambio de estado. Si volverla instantánea no resta claridad, quítala.
2. **Solo propiedades compuestas en GPU (`Floor`):** animar únicamente `transform` y `opacity` (y puntualmente `clip-path`, `mask` o `filter: blur()` en capas aisladas que sostengan ≥ 60 fps). **Prohibido `transition: all`** y prohibido animar `width`, `height`, `top`, `left`, `margin` o `padding`.
3. **Salidas más rápidas que entradas (Asimetría temporal):**
   - `--dur-micro`: `120ms` (clic/press, check, cambio de color)
   - `--dur-short`: `220ms` (hover, tooltip, dropdown, tab indicator)
   - `--dur-long`: `420ms` (modal, drawer, acordeón, reveal principal)
   - Curvas: `--ease-out` (`cubic-bezier(0.22, 1, 0.36, 1)`) al **entrar**, `--ease-in` (`cubic-bezier(0.4, 0, 1, 1)`) al **salir** en un **60–75 % de la duración de entrada**, `--ease-in-out` para toggles/conmutaciones.
   - *Stagger* (escalonamiento): `30–50ms` entre ítems/filas, `60–100ms` entre bloques, máximo `500ms` totales una sola vez.
4. **Carácter de movimiento y presupuesto:** elegir un carácter coherente con el producto (`still` / `severe` 0.7× / `brisk` 0.85× / `calm` 1.0–1.3× / `playful` con spring solo en acciones clave) y limitar a **máximo 3 primitivas de movimiento por pantalla**.
5. **Éxito silencioso (*Silent Success*):** si el usuario ya ve el resultado directo en la interfaz (ej. un ítem tachado, texto copiado con cambio de etiqueta a `"Copiado"`), **no lanzar un toast redundante**. Reservar toasts para errores o efectos que la pantalla actual no muestra.
6. **Actualización optimista con rollback:** reflejar cambios seguros al instante y enviar la petición en segundo plano; si falla, revertir visualmente sobre `--dur-short` y mostrar error persistente con botón `"Reintentar"`.
7. **Accesibilidad irrenunciable (`Floor`):**
   - Todo movimiento espacial colapsa bajo `@media (prefers-reduced-motion: reduce)` a un cross-fade de opacidad de `150ms` o cambio inmediato manteniendo el estado funcional intacto.
   - **El anillo de foco (`:focus-visible`) nunca se anima:** debe aparecer de forma instantánea.
   - **Paridad de teclado:** toda micro-interacción activada en `:hover` debe tener equivalente en `:focus-visible` o ser puramente decorativa (y envuelta en `@media (hover: hover)`).
   - **Tooltips (WCAG 1.4.13):** retardo de `800–1000ms` en hover, **`0ms` en foco**, permanece visible al mover el puntero encima y se cierra con `Escape`.
   - **Nunca contenido invisible atrapado en `opacity: 0`:** usar `@starting-style` o encapsular animaciones de entrada tras confirmación de carga sin dejar el contenido oculto si falla JS.
   - **Bucles continuos:** prohibidos salvo indicadores de carga o animaciones pausables; cualquier movimiento continuo > 5s exige control visible de pausa (WCAG 2.2.2) y se detiene con `prefers-reduced-motion`.

---

## 2. Contrato de los 8 Estados Interactivos

Todo control interactivo relevante (botón, input, select, tab, card accionable) debe contemplar explícitamente estos 8 estados sin saltos de layout:

| Estado | Disparo | Tratamiento recomendado |
| --- | --- | --- |
| **1. Default** | Reposo | Estilo base; borde de grosor constante (`1px`) y `outline: 2px solid transparent` reservado. |
| **2. Hover** | Puntero dentro de `@media (hover: hover)` | Una sola señal clara (paso de color/superficie o elevación sutil de `1px`), nunca múltiples transformaciones compitiendo. |
| **3. Focus** | Teclado / foco programático (`:focus-visible`) | Anillo instantáneo ≥ 3:1 (sin transición sobre `outline`); en inputs usar `outline-offset` negativo para no chocar con campos vecinos. |
| **4. Active** | Presión activa | Caída táctil `translateY(1px)` o paso de color más profundo en `120ms`. |
| **5. Disabled** | No interactivo | Los **3 canales juntos**: `opacity: 0.55`, `cursor: not-allowed` y atributo nativo `disabled` (o `aria-disabled="true"` cuando deba seguir enfocable con explicación). |
| **6. Loading** | En curso | Progreso inline (spinner tras `150–300ms`, visible al menos `300ms`) manteniendo legible el ancho/altura del botón sin salto horizontal. |
| **7. Error** | Fallo de validación o red | Borde `--color-error` + mensaje concreto en la línea reservada (`min-height: 1lh`) + `aria-invalid="true"` + `aria-describedby`; opcional sacudida amortiguada. |
| **8. Success** | Confirmado por el servidor | Mostrar el resultado real (o check breve en el mismo control). Nunca mostrar éxito falso sin respuesta real. |

---

## 3. Catálogo de las 20 Transiciones de Alto Oficio

### Grupo A — Feedback de Controles y Activación (6)

1. **Checkbox check (*auto-dibujado*):**
   - *Detalle de oficio:* el trazo del check se dibuja progresivamente sobre sí mismo (`stroke-dasharray` → `stroke-dashoffset: 0`) con un leve resorte de caja (`scale(0.95 → 1)` en `180ms`).
   - *Cuándo usar:* listas de tareas, filtros, preferencias y toggles de consentimiento.
   - *A11y / Reduced motion:* usar `<input type="checkbox">` nativo accesible; en `reduce` mostrar el check instantáneamente con opacidad.

2. **Like button (*partículas radiales*):**
   - *Detalle de oficio:* pulso rápido del ícono de corazón (`scale(0.85 → 1.18 → 1)`) acompañado de 6–8 micropartículas radiales que se dispersan y desvanecen en `320ms`.
   - *Cuándo usar:* favoritos, reacciones o guardados de alta afinidad emocional (evitar en tablas enterprise densas).
   - *A11y / Reduced motion:* `aria-pressed="true|false"`; en `reduce` cambiar relleno y color al instante sin partículas.

3. **Icon swap (*intercambio con blur + escala*):**
   - *Detalle de oficio:* el ícono saliente reduce escala (`0.75`), desenfoca suavemente (`blur(4px)`) y cae a `opacity: 0` mientras el entrante emerge en paralelo (`160–200ms`).
   - *Cuándo usar:* copiar al portapapeles (`Copy → Check`), alternar tema (`Sun ↔ Moon`), reproducir/pausar, mostrar/ocultar contraseña.
   - *A11y / Reduced motion:* actualizar `aria-label` o `aria-pressed`; en `reduce` cross-fade de `120ms` sin escala ni blur.

4. **Success check (*resolución desde blur pesado*):**
   - *Detalle de oficio:* el círculo verde/semántico y el check emergen desde un blur marcado (`blur(10px) → 0`) con `scale(0.7 → 1)` y curva `--ease-out` firme.
   - *Cuándo usar:* confirmación de pago completado, publicación o verificación de identidad.
   - *A11y / Reduced motion:* anunciar con `role="status"` / `aria-live="polite"`; en `reduce` aparecer con fade simple de `150ms`.

5. **Learn more hover (*flecha que se abre*):**
   - *Detalle de oficio:* en `:hover` y `:focus-visible`, el chevron/flecha se desplaza `3–4px` o revela su cuerpo de trazo al tiempo que el contenedor sutilmente respira (`200ms --ease-out`).
   - *Cuándo usar:* enlaces editoriales, tarjetas navegables y CTAs secundarios (evitar la etiqueta vaga `"Learn more"` y usar verbo específico como `"Ver arquitectura"`).
   - *A11y / Reduced motion:* replicar exactamente en `:focus-visible`; en `reduce` mantener solo cambio de color/subrayado.

6. **Error state shake (*sacudida amortiguada*):**
   - *Detalle de oficio:* oscilación horizontal con **amplitud decreciente** donde la última sacudida es notablemente más pequeña (`0 → -6px → +5px → -3px → +1.5px → 0` en `360ms`), sincronizada con la aparición del mensaje de error inline.
   - *Cuándo usar:* error de validación al enviar un formulario o código PIN/OTP inválido.
   - *A11y / Reduced motion:* acompañar siempre de mensaje claro en `role="alert"` + `aria-invalid="true"` + foco en el primer campo inválido; en `reduce` omitir desplazamiento y resaltar borde/mensaje inmediatamente.

---

### Grupo B — Estados de Carga y Revelado de Datos Anti-Snap (6)

7. **Skeleton loader and reveal (*cross-fade difuminado*):**
   - *Detalle de oficio:* al llegar los datos, el esqueleto no "desaparece de golpe"; cruza hacia el contenido real mediante un breve cross-fade difuminado (`blur(4px) → 0`, `opacity 0 → 1` en `240ms`) manteniendo idéntica geometría (cero CLS).
   - *Cuándo usar:* tarjetas de perfil, tablas, feeds y paneles de detalle con carga asíncrona.
   - *A11y / Reduced motion:* `aria-busy="true"` durante la carga y `aria-busy="false"` al resolver; en `reduce` corte de opacidad de `150ms` sin blur.

8. **Shimmer text (*barrido de bordes suaves*):**
   - *Detalle de oficio:* un destello de gradiente con bordes muy suaves (`background-clip: text`) barre periódicamente el texto de estado activo (*"Buscando en la web…"*, *"Analizando documento…"*).
   - *Cuándo usar:* procesos en curso, respuestas streaming o búsqueda asíncrona > 300ms.
   - *A11y / Reduced motion:* respetar contraste mínimo en estado base y anunciar inicio/fin con `aria-live="polite"`; en `reduce` texto estático con indicador estable.

9. **Organic shimmer (*brillo ambiental en bordes*):**
   - *Detalle de oficio:* en lugar de la banda gris diagonal genérica, un halo radial/perimetral suave recorre orgánicamente los bordes del contenedor mientras procesa.
   - *Cuándo usar:* vistas previas multimedia, tarjetas generadas o paneles de carga en productos de alto craft.
   - *A11y / Reduced motion:* baja intensidad cromática (sin neón estridente); en `reduce` usar pulso muy sutil de opacidad o borde estático.

10. **Number pop-in (*dígitos escalonados*):**
    - *Detalle de oficio:* cada dígito entra o gira en cascada con un desfase mínimo (`25–40ms` entre dígitos) usando `font-variant-numeric: tabular-nums` para evitar temblores horizontales.
    - *Cuándo usar:* métricas reales de dashboard, totales de carrito o cambios de saldo tras actualizar filtros (solo sobre cifras reales, nunca inventadas).
    - *A11y / Reduced motion:* anunciar únicamente el valor final en `aria-live="polite"`; en `reduce` renderizar el valor final al instante.

11. **Text state swaps (*intercambio con blur suave*):**
    - *Detalle de oficio:* al mutar el estado textual de un botón o badge (*"Guardar" → "Guardando…" → "Guardado"*), el texto anterior sale con un leve desplazamiento vertical (`-4px`) y blur suave mientras entra el nuevo (`180ms`), reservando ancho estable.
    - *Cuándo usar:* botones de acción asíncrona, indicadores de sincronización y pills de estado en vivo.
    - *A11y / Reduced motion:* `aria-live="polite"` en el contenedor de estado; en `reduce` sustitución inmediata.

12. **Text reveal (*segunda línea rezagada*):**
    - *Detalle de oficio:* el titular entra primero (`translateY(8px) → 0`, `opacity 0 → 1`) y la línea secundaria/subtítulo le sigue con un retardo sutil de `70–100ms`, creando ritmo de lectura sin lentitud.
    - *Cuándo usar:* encabezados de bienvenida, paneles vacíos o apertura de vista (una sola vez por carga, total ≤ 500–800ms).
    - *A11y / Reduced motion:* contenido visible por defecto si JS falla; en `reduce` sin desplazamiento.

---

### Grupo C — Superficies, Capas y Navegación Espacial (3)

13. **Dropdown menu morph (*crece desde el botón*):**
    - *Detalle de oficio:* el menú no aparece flotando desconectado; fija `transform-origin` en la esquina exacta del disparador y se expande desde el botón (`scale(0.92) → 1`, `opacity 0 → 1`, `200ms --ease-out`), cerrando más rápido (`130ms --ease-in`).
    - *Cuándo usar:* menús de acciones, selectores custom accesibles, popovers y selectores de workspace.
    - *A11y / Reduced motion:* preferir Popover API + navegación por flechas, `Escape`, `aria-expanded` y retorno de foco al disparador.

14. **Gooey plus reveal (*estiramiento líquido SVG*):**
    - *Detalle de oficio:* al pulsar un botón `+` flotante, un filtro SVG (`feGaussianBlur` + `feColorMatrix`) crea una unión líquida mientras brotan las acciones radiales/verticales y el `+` rota a `×`.
    - *Cuándo usar:* menús rápidos creativos o apps móviles/creativas con carácter `playful` (no abusar en interfaces administrativas densas).
    - *A11y / Reduced motion:* mantener botones reales `<button>` con `aria-expanded`, `Escape` y orden lógico de `Tab`; en `reduce` desplegar menú estándar sin filtro metaball.

15. **Toast open/close (*sale más rápido de lo que llega*):**
    - *Detalle de oficio:* entrada expresiva (`260–320ms --ease-out`, leve ascenso + escala `0.96 → 1`), permanencia `4–6s` que **se pausa en `:hover` y `:focus-within`**, y **salida ágil en 60–75 % del tiempo (`150–180ms --ease-in`)**.
    - *Cuándo usar:* fallos recuperables con acción *"Reintentar"*, confirmación con *"Deshacer (Undo)"* o eventos en segundo plano invisibles en la vista actual (respetar *Silent Success*).
    - *A11y / Reduced motion:* `role="status"` (informativo) o `role="alert"` (error persistente que no se autocierra); nunca robar el foco del usuario.

---

### Grupo D — Exploración Táctil, Profundidad y Colecciones (3)

16. **3D tilt (*inclinación 3D + reflejo especular bajo cursor*):**
    - *Detalle de oficio:* `perspective(800px)` con `rotateX/rotateY` acotado (`±6°–10°`) siguiendo el puntero + una capa de brillo especular radial (`radial-gradient` en `--mx, --my`) que acompaña el cursor suavemente.
    - *Cuándo usar:* tarjetas de pago/membresía, coleccionables o piezas destacadas de producto (máximo 1 elemento protagonista por pantalla).
    - *A11y / Reduced motion:* activar **solo** dentro de `@media (hover: hover) and (pointer: fine)` y desactivar totalmente con `prefers-reduced-motion: reduce`.

17. **Avatar group hover (*los vecinos también se elevan*):**
    - *Detalle de oficio:* al pasar sobre un avatar apilado, el elemento focal asciende y se separa ligeramente mientras sus **vecinos inmediatos (`+1` / `-1`) también se elevan proporcionalmente** (efecto ola), revelando el tooltip con el nombre.
    - *Cuándo usar:* colaboradores en línea, asignados a un ticket o participantes de un proyecto.
    - *A11y / Reduced motion:* cada avatar interactivo es enfocable por teclado (`:focus-visible` replica la elevación) con nombre accesible; en `reduce` solo cambia z-index/borde sin desplazamiento.

18. **Card stack hover (*abanico con spring overshoot*):**
    - *Detalle de oficio:* un mazo de tarjetas apiladas se abre en abanico al interactuar usando una curva elástica sutil (`cubic-bezier(0.34, 1.56, 0.64, 1)`) con ligero *overshoot* controlado antes de asentarse.
    - *Cuándo usar:* previsualizaciones de galerías, colecciones de documentos o adjuntos agrupados.
    - *A11y / Reduced motion:* garantizar apertura también con clic/teclado en dispositivos táctiles (cero dependencia exclusiva de `:hover`); en `reduce` despliegue lineal/instantáneo sin rebote.

---

### Grupo E — Limpieza y Celebración de Hitos (2)

19. **Input clear with dissolve (*disolución con sombra bajo cada palabra*):**
    - *Detalle de oficio:* al pulsar el botón `×` de limpiar búsqueda, el texto saliente se desvanece palabra a palabra con ligero desplazamiento y sombra difusa antes de dejar el campo listo y enfocado nuevamente.
    - *Cuándo usar:* barras de búsqueda, filtros rápidos y campos de prompt.
    - *A11y / Reduced motion:* el botón limpiar debe tener `aria-label="Limpiar búsqueda"`, hit target cómodo y **devolver el foco al `<input>`** tras limpiar; en `reduce` vaciado inmediato.

20. **Confetti burst (*partículas con gravedad que aterrizan sobre el botón*):**
    - *Detalle de oficio:* ráfaga breve de partículas con física de gravedad que nacen alrededor del botón primario y algunas aterrizan/rebotan sobre su borde superior antes de desvanecerse (`< 1.2s`, `<canvas>` ligero o DOM reciclado).
    - *Cuándo usar:* **exclusivamente en hitos de alto valor** (primera publicación, compra completada, lanzamiento de campaña, meta alcanzada). Prohibido en guardados rutinarios o acciones frecuentes.
    - *A11y / Reduced motion:* `pointer-events: none`, `aria-hidden="true"`, y desactivado por completo bajo `prefers-reduced-motion: reduce` (manteniendo solo la confirmación textual/visual estable).

---

## 4. Checklist Rápido de Auditoría Motion (Verificable en Código y Playwright)

- [ ] **Floor:** ¿Cero `transition: all` y cero animaciones de `width`/`height`/`top`/`left`/`margin`/`padding`?
- [ ] **Floor:** ¿Existe `@media (prefers-reduced-motion: reduce)` cubriendo transiciones y `@keyframes`?
- [ ] **Floor:** ¿El anillo `:focus-visible` aparece al instante (sin transición sobre `outline`)?
- [ ] **Floor:** ¿Todo `<video autoplay>` lleva `muted` y `playsinline`, y toda animación continua > 5s tiene control de pausa?
- [ ] **Floor:** ¿El contenido permanece visible si falla JS (sin `.reveal { opacity: 0 }` sin guarda)?
- [ ] **Reflex:** ¿Las salidas de toasts, menús y modales son más rápidas (60–75 %) que sus entradas?
- [ ] **Reflex:** ¿Las tarjetas, skeletons y swaps de estado evitan cortes bruscos (*hard snaps*) y saltos de layout (CLS)?
- [ ] **Reflex:** ¿Se respeta *Silent Success* y un presupuesto ≤ 3 primitivas de movimiento por pantalla?
