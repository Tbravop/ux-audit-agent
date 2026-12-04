# Mejores Prácticas por Componente UI (WAI-ARIA APG · WCAG 2.2 AA · NN/g)

Referencia local y 100 % portable para evaluar **adecuación de patrón (*Pattern Fit*)**, **semántica HTML/ARIA**, **contratos de teclado**, **estados obligatorios** y **antipatrones auditables** de los 10 componentes UI esenciales.

---

## 1. Botones (`button`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - Usar `<button>` para **acciones** dentro de la aplicación (enviar, abrir modal, guardar, aplicar filtro).
  - Usar `<a href="...">` para **navegación** entre vistas/URLs reales.
  - Mantener un máximo de **1 botón primario (CTA principal)** por vista, barra de herramientas o diálogo; el resto debe bajar a variante secundaria o terciaria.
- **Semántica y WAI-ARIA APG:**
  - HTML nativo `<button type="button">` o `<button type="submit">`.
  - Nombre accesible obligatorio (texto visible o `aria-label` claro en botones de solo ícono; el SVG/ícono lleva `aria-hidden="true"`).
  - Botones toggle exponen `aria-pressed="true|false"`.
- **Contrato de teclado:**
  - `Tab` recibe foco; `Enter` y `Space` activan; indicador `:focus-visible` con contraste `≥ 3:1`.
- **Estados obligatorios:** `default`, `hover`, `active`, `focus-visible`, `disabled` (`cursor: not-allowed` y diferenciación visual clara), `loading` (`aria-busy="true"` + bloqueo de doble envío).
- **Antipatrones críticos:** `<div>`/`<span>` con `onclick`, `type="reset"` / botón "Limpiar" en formularios, microcopy genérico (`Enviar`, `Ok`, `Ver más`), botones muertos sin respuesta, múltiples CTAs primarios compitiendo en el mismo bloque, hitbox móvil `< 44×44px`.

---

## 2. Menús y Navegación (`menu-navigation`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - Navegación principal L1 acotada a **5–7 ítems** (Ley de Hick) y máximo **2 niveles** de profundidad en menús desplegables.
  - En escritorio con espacio suficiente, **no ocultar toda la navegación primaria** detrás de un ícono hamburguesa.
  - En móvil, usar barra inferior (3–5 destinos con ícono + texto) o menú drawer etiquetado ("Menú").
- **Semántica y WAI-ARIA APG:**
  - `<nav aria-label="...">` con lista `<ul>`/`<li>` y `<a href>`.
  - Marcar la sección actual con `aria-current="page"` más diferenciador visual no dependiente solo de color.
  - Menús desplegables de acciones usan `aria-haspopup="menu"`, `aria-expanded`, `role="menu"` y `role="menuitem"`.
- **Contrato de teclado:**
  - En barra de enlaces: `Tab` recorre enlaces y `Enter` navega.
  - En menús de acciones (`role="menu"`): `ArrowDown`/`ArrowUp` recorren ítems, `Home`/`End` saltan al primero/último, `Escape` cierra y devuelve foco al botón disparador.
- **Estados obligatorios:** `default`, `hover`, `active/current`, `focus-visible`, `expanded`/`collapsed`.
- **Antipatrones críticos:** submenús accesibles solo con `:hover` (rotos en móvil y teclado), enlaces `href="#"` sin destino real, falta de indicador de vista actual, barra desktop apretada o desbordada en móvil.

---

## 3. Dropdowns, Selects y Comboboxes (`dropdown-select`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - **2 opciones binarias ("Sí/No", "Activo/Inactivo"):** **NO usar dropdown** → usar `Switch` o `Checkbox`.
  - **3–4 opciones cortas visibles:** preferir `Radio Group` o `Segmented Control` (evita 1 clic extra y deja todas las opciones a la vista).
  - **5–15 opciones:** `<select>` nativo o dropdown estándar.
  - **> 15 opciones:** usar **Combobox con búsqueda/autocompletado** (o agrupación con `<optgroup>`).
- **Semántica y WAI-ARIA APG:**
  - Preferir `<select>` nativo asociado a `<label for>`.
  - En dropdowns custom: botón con `aria-haspopup="listbox"` + `aria-expanded` + `aria-controls` hacia `role="listbox"` / `role="option"` (`aria-selected`), o `role="combobox"` con `aria-activedescendant`.
- **Contrato de teclado:**
  - `Enter`, `Space` o `ArrowDown` abre; `ArrowDown`/`ArrowUp` navega opciones; `Enter` selecciona; `Escape` cierra y devuelve el foco al disparador.
- **Estados obligatorios:** `default`, `open`, `option-focused`, `selected`, `disabled`, `invalid/error`, `empty` (cuando hay búsqueda sin coincidencias).
- **Antipatrones críticos:** `<select>` sin `<label>`, dropdown con ≤ 2 opciones, listas de > 15 elementos sin buscador, filtro dropdown que no actualiza los resultados al cambiar, pérdida de foco al cerrar con `Escape`.

---

## 4. Modales y Diálogos (`modal-dialog`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - Reservar exclusivamente para decisiones obligatorias, acciones destructivas irreversibles o sub-tareas breves enfocadas.
  - **NO usar modales** para errores/éxitos simples de formulario (usar mensajes inline o toasts), **no apilar modales** uno encima de otro y evitar modales de pantalla completa en móvil.
- **Semántica y WAI-ARIA APG:**
  - Preferir `<dialog>` nativo o `role="dialog"` / `role="alertdialog"` con `aria-modal="true"` y `aria-labelledby` apuntando al título visible.
- **Contrato de teclado:**
  - **Focus trap obligatorio:** `Tab` / `Shift+Tab` ciclan únicamente dentro del diálogo.
  - `Escape` cierra el diálogo (salvo confirmación crítica que exija elección explícita) y **devuelve el foco al elemento disparador**.
- **Estados obligatorios:** `open`, `closing`, `loading` en CTA de confirmación, foco inicial controlado.
- **Antipatrones críticos:** ausencia de focus trap, no cerrar con `Escape`, botones ambiguos en confirmaciones destructivas (ej. `"Cancelar"` dentro de *"¿Deseas cancelar tu pedido?"* → usar `"Sí, cancelar pedido"` y `"Mantener pedido"`), modal gigante con scroll interno en móvil.

---

## 5. Pestañas / Tabs (`tabs`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - Usar para **2 a 7 secciones** mutuamente excluyentes del mismo nivel jerárquico.
  - **NO usar** para pasos secuenciales obligatorios (usar *Stepper/Wizard*) ni anidar tabs dentro de tabs.
- **Semántica y WAI-ARIA APG:**
  - Contenedor `role="tablist"` (`aria-label`), disparadores `role="tab"` con `aria-selected="true|false"` y `aria-controls`, paneles `role="tabpanel"` con `aria-labelledby`.
- **Contrato de teclado:**
  - `ArrowRight`/`ArrowLeft` (en horizontal) o `ArrowDown`/`ArrowUp` (en vertical) mueven la selección entre pestañas; `Home`/`End` saltan al inicio/fin; `Tab` entra al contenido del panel activo.
- **Estados obligatorios:** `default`, `selected`, `hover`, `focus-visible`, `disabled`.
- **Antipatrones críticos:** > 7 pestañas sin control de desbordamiento, estado activo comunicado solo por color (sin borde/peso/indicador), pestañas implementadas como `<div>` sin `role="tablist"`, ruptura de deep-linking cuando aplica.

---

## 6. Campos de Formulario e Inputs (`form-input`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - Solicitar solo información estrictamente necesaria; diagramación en **1 columna** para flujos secuenciales; agrupar formularios con **≥ 8 campos** usando `<fieldset>` + `<legend>` o dividir en pasos.
- **Semántica y WAI-ARIA APG:**
  - `<label for="id">` persistente y visible siempre encima del campo.
  - Tipos semánticos (`type="email"`, `type="tel"`, `type="number"`, `type="date"`), `inputmode`, `autocomplete`.
  - Errores vinculados con `aria-invalid="true"` + `aria-describedby` hacia un texto humano (`[Qué falló] + [Cómo corregirlo]`).
- **Contrato de teclado:**
  - Orden lógico de tabulación vertical; al enviar con errores, mover el foco al primer campo inválido o al resumen superior de errores.
- **Estados obligatorios:** `empty`, `filled`, `focus`, `valid`, `invalid`, `disabled`, `read-only`.
- **Antipatrones críticos:** depender solo de `placeholder` sin `<label>`, botón `"Limpiar"` / `type="reset"`, validar solo al enviar sin pista previa de formato, borrar los datos escritos por el usuario ante un error, comunicar error solo con borde rojo.

---

## 7. Tablas de Datos (`data-table`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - Usar para comparar múltiples registros por atributos compartidos (dashboards, listados enterprise). En móvil, contemplar scroll horizontal contenido (`overflow-x: auto`) o colapso a tarjetas cuando hay demasiadas columnas.
- **Semántica y WAI-ARIA APG:**
  - `<table>` nativo con `<thead>`, `<tbody>`, `<th scope="col|row">`, `<caption>` o `aria-label`.
  - Columnas ordenables exponen `aria-sort="ascending|descending|none"` con `<button>` dentro del `<th>`.
- **Contrato de teclado:**
  - Controles de ordenamiento, selección y acciones de fila operables con teclado; contenedores con scroll horizontal enfocables (`tabindex="0"`).
- **Estados obligatorios:** `loading` (skeleton proporcional), `empty` (con causa y CTA "Limpiar filtros"), `error` (con "Reintentar"), `sorted`, `filtered`.
- **Antipatrones críticos:** tablas construidas solo con `<div>` sin roles `table`/`grid`, ausencia de `<th scope>`, columnas numéricas/monetarias desalineadas a la izquierda sin `tabular-nums`, desbordamiento horizontal que rompe el viewport móvil, tablas largas (> 10 filas) sin ordenamiento ni búsqueda/filtros.

---

## 8. Tooltips y Popovers (`tooltip-popover`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - **Tooltip:** aclaración breve y no esencial (solo texto corto). Nunca colocar datos obligatorios ni botones dentro de un tooltip.
  - **Popover:** contenido enriquecido o controles interactivos (filtros avanzados, selectores de fecha, acciones contextuales).
- **Semántica y WAI-ARIA APG:**
  - Tooltip: `role="tooltip"` vinculado desde el disparador con `aria-describedby`.
  - Popover: disparador `<button aria-expanded aria-controls>` abriendo panel con rol adecuado (`dialog`/`menu`/`listbox`).
- **Contrato de teclado:**
  - Tooltip debe aparecer tanto en `:hover` como en **`:focus`** y poder cerrarse con `Escape` (WCAG 1.4.13 *Content on Hover or Focus*).
  - Popover debe abrir con `Enter`/`Space`, permitir navegar controles internos y cerrar con `Escape` devolviendo foco.
- **Estados obligatorios:** `hidden`, `visible` (hover y focus en tooltip; click/teclado en popover).
- **Antipatrones críticos:** tooltips accesibles solo por `:hover` (invisibles en teclado y pantallas táctiles), depender de `title="..."` nativo para ayuda clave, botones/enlaces atrapados dentro de un tooltip.

---

## 9. Acordeones (`accordion`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - Divulgación progresiva de secciones secundarias, especificaciones o FAQs con preguntas reales del producto. No usar si el usuario necesita comparar simultáneamente todo el contenido.
- **Semántica y WAI-ARIA APG:**
  - Preferir `<details>` + `<summary>` nativo, o `<button aria-expanded="true|false" aria-controls="...">` envuelto dentro del nivel de encabezado correspondiente (`<h3><button>...</button></h3>`).
- **Contrato de teclado:**
  - `Enter` y `Space` alternan expansión; `Tab` recorre los encabezados y controles internos cuando el panel está abierto.
- **Estados obligatorios:** `collapsed`, `expanded`, `hover`, `focus-visible`, `disabled`.
- **Antipatrones críticos:** disparador hecho con `<div>` o `<h3 onClick>` no enfocable por teclado, ausencia de `aria-expanded`, ícono indicador que no cambia visualmente al expandir.

---

## 10. Alertas, Banners y Toasts (`toast-alert`)

- **Cuándo usar / NO usar (*Pattern Fit*):**
  - **Toast / Snackbar:** confirmación breve no crítica (`"Cambios guardados"`, auto-cierre 3–5 s, opción `"Deshacer"` en acciones reversibles).
  - **Banner / Alerta Inline:** errores críticos, caídas de red o advertencias que requieren acción del usuario (persistentes hasta resolverse).
- **Semántica y WAI-ARIA APG:**
  - Confirmaciones e información: `role="status"` + `aria-live="polite"`.
  - Errores críticos: `role="alert"` + `aria-live="assertive"`.
- **Contrato de teclado:**
  - Cualquier botón interno (`Cerrar`, `Reintentar`, `Deshacer`) debe ser alcanzable con `Tab` y activable con `Enter`/`Space`.
- **Estados obligatorios:** `info`, `success`, `warning`, `error`, `dismissed`.
- **Antipatrones críticos:** mostrar errores críticos que requieren lectura/acción en un toast que desaparece en 3 segundos, comunicar severidad solo mediante color sin ícono/texto, exponer códigos internos (`ERR_500`, `SQL_ERR`).
