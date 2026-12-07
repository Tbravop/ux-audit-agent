# Árboles de Decisión y Juicio de Diseño UX (Nivel Página y Flujo)

Guía de referencia técnica para evaluar **decisiones estructurales de diseño con tradeoffs explícitos**, basada en señales medibles (código + geometría en vivo con Playwright), Patrones Enterprise, NN/g, Baymard Institute, Ley de Hick, Ley de Miller y WCAG 2.2 AA.

> **Principio rector:** El juicio de diseño no usa dogmas absolutos ("los filtros siempre van arriba"), sino **árboles de decisión contextuales**: *Arquetipo de vista → Señales medidas → Tradeoff → Decisión recomendada*.

---

## 1. Skill Determinista: Ubicación de Filtros (`filter-placement`)

**Pregunta:** ¿Los filtros de un dashboard o listado deben ir **arriba (Top Filter Bar)**, **a la izquierda (Left Faceted Sidebar)** o en un **Drawer lateral colapsable**?

### Árbol de Decisión
1. **1–5 filtros compactos** (fecha, estado, categoría, buscador) en **Dashboard analítico o Tabla ancha (`>= 6` columnas)**:
   - **Decisión:** **Barra horizontal superior (Top Filter Bar)**.
   - **Tradeoff:** Maximiza el 100 % del ancho útil para gráficos y columnas de tabla y alinea filtros + resultados en un único eje vertical. Ponerlos en un panel lateral fijo desperdicia `240–320px` horizontales y dispara scroll horizontal innecesario.
2. **`>= 6` facetas o filtros jerárquicos/checkboxes multi-selección** y **NO existe sidebar de navegación izquierdo fijo**:
   - **Decisión:** **Panel lateral izquierdo (Left Faceted Sidebar, `240–280px`)**.
   - **Tradeoff:** Evita que los filtros se apilen en 2–3 filas arriba empujando los datos fuera del *above-the-fold*; permite escaneo vertical rápido de muchas facetas.
3. **`>= 6` facetas** y **SÍ existe sidebar de navegación izquierdo fijo**:
   - **Decisión:** **Botón `"Filtros (N)"` → Side Drawer colapsable** (o panel de filtros colapsable bajo demanda).
   - **Tradeoff:** Evita el **antipatrón de doble sidebar** (Nav + Filtros ocupando `> 35 %` del viewport de `1440px` y comprimiendo datos/tablas).
4. **Barra superior saturada (`height > 120px` o *wrap* en `>= 2` filas)**:
   - **Decisión:** Migrar los filtros secundarios a **"Más filtros" (Drawer)** o pasar a **Left Faceted Sidebar** si no hay nav lateral fijo.
5. **Visibilidad del estado filtrado (`>= 3` filtros sin chips activos ni botón "Limpiar filtros")**:
   - **Decisión:** Añadir **chips de filtros activos** removibles individualmente + acción **"Restablecer filtros"** (Nielsen #1 y #3).

---

## 2. Skill Determinista: Progreso en Flujos Multi-Paso / Creación (`wizard-progress`)

**Pregunta:** ¿Un procedimiento con pasos de creación, onboarding o checkout informa claramente en qué paso está el usuario y le da control de avance/retroceso?

### Señales de Flujo Multi-Paso
- Botones secuenciales (`Siguiente`, `Continuar`, `Anterior`, `Paso siguiente`, `Next`, `Back`).
- Variables de estado en código (`step`, `currentStep`, `activeStep`, `wizardStep`, `stepIndex`).
- Rutas secuenciales (`/paso-1`, `/step-2`, `/checkout/envio` → `/checkout/pago`).

### Reglas de Decisión
1. **Ausencia de indicador de progreso (`<ol>` stepper, `role="progressbar"`, `aria-current="step"`, `"Paso X de Y"`):**
   - **Decisión (Alto N3):** Incorporar **Stepper visible y semántico** (`Paso X de Y`, diferenciando *completado*, *actual* y *pendiente*, con nombres descriptivos cortos en cada paso — no solo números sin etiqueta).
   - **Tradeoff:** Sin horizonte claro de duración, el usuario experimenta incertidumbre y abandona antes de completar la creación (Nielsen #1).
2. **Ausencia de botón `"Anterior"` o retorno a pasos completados:**
   - **Decisión (Alto N3):** Permitir retroceder y editar pasos previos **conservando los datos ingresados** (Nielsen #3).
3. **Flujo de creación o transacción de `>= 3` pasos sin pantalla de revisión final:**
   - **Decisión (Medio N2):** Añadir paso final **"Revisar y confirmar"** con resumen editable antes del envío definitivo (Nielsen #5).

---

## 3. Skill Determinista: Segmentación Progresiva de Formularios (`progressive-form`)

**Pregunta:** ¿Cuándo un formulario debe mantenerse en 1 pantalla, cuándo agruparse en secciones y cuándo dividirse en pasos paulatinos?

### Escala Progresiva de Decisión
1. **1–5 campos:**
   - **Decisión:** Mantener en **una sola pantalla y una sola columna**.
   - **Tradeoff:** Dividir un formulario tan corto en pasos añade clics artificiales y empeora la velocidad percibida.
2. **6–10 campos sin agrupadores (`<fieldset>` / secciones temáticas):**
   - **Decisión (Medio N2):** Aplicar **Chunking visual** en 2–3 bloques con `<fieldset>` + `<legend>` (o tarjetas con subtítulos claros), manteniendo **1 columna**.
3. **11–17 campos** (o altura vertical `> 1.8 × viewportHeight` en una sola vista):
   - **Decisión (Medio-Alto N2/N3):** **Dividir de forma paulatina** en un **Wizard de 3–4 pasos** (con indicador `Paso X de Y`) o **Acordeón secuencial** y aplicar **divulgación progresiva** para campos opcionales o condicionales.
4. **`>= 18` campos** (o altura vertical `> 2.5 × viewportHeight` en una sola vista):
   - **Decisión (Alto N3):** **División obligatoria en Wizard multi-paso (3–5 pasos lógicos)** con stepper visible, guardado de borrador/autoguardado y pantalla de resumen final.
5. **Formularios en múltiples columnas no relacionadas (`>= 3` inputs por fila o grid multi-columna en formularios largos):**
   - **Decisión (Medio N2):** Consolidar en **1 sola columna** (salvo pares naturalmente inseparables como *Ciudad + Código Postal* o *Fecha inicio + Fecha fin*). Los formularios multicolumna provocan lectura en zig-zag y omisión de campos (NN/g & Baymard).

---

## 4. Skill Determinista: Modal vs. Side Drawer vs. Página Dedicada (`modal-vs-drawer`)

**Pregunta:** ¿El contenido/formulario actual pertenece realmente a un modal o excede su capacidad cognitiva y espacial?

### Árbol de Decisión
- **Confirmación breve, decisión binaria o formulario de 1–5 campos sin scroll interno:** **Modal (`role="dialog"`)** es adecuado.
- **Formulario de creación/edición de `6–10` campos, filtros avanzados o panel de inspección contextual que se beneficia de ver el listado detrás:** **Side Drawer lateral (`480–640px`)**.
- **Formulario complejo (`>= 11` campos), flujo multi-paso, o modal con scroll interno elevado (`scrollHeight > clientHeight * 1.25`):** **Página dedicada con URL propia** (protege contra pérdida accidental de datos al pulsar `Escape` o hacer clic en el backdrop y permite compartir enlaces/volver atrás).

---

## 5. Skill Determinista: Densidad de Dashboard y Doble Sidebar (`dashboard-density`)

**Pregunta:** ¿El layout del dashboard protege el espacio útil de datos y mantiene jerarquía clara de KPIs?

### Árbol de Decisión
1. **Doble Sidebar (`hasDoubleSidebar = true` o `mainContentWidthRatio < 0.62` en `1440px`):**
   - **Decisión (Alto N3):** Eliminar o volver colapsable uno de los paneles laterales (por ejemplo, mover filtros a barra superior o Drawer) para devolver `>= 72 %` del ancho útil al contenido principal.
2. **Sobrecarga de tarjetas KPI (`kpiCardCount > 6` en el mismo nivel visual):**
   - **Decisión (Medio N2):** Priorizar **3–5 KPIs primarios** arriba (vinculados a objetivos FOP) y mover métricas secundarias a pestañas, sub-vistas o expansión progresiva.

---

## 6. Skill Determinista: Navegación Principal — Top Nav vs. Left Sidebar (`navigation-layout`)

**Pregunta:** ¿La navegación principal encaja en una barra horizontal superior o requiere un sidebar lateral colapsable?

### Árbol de Decisión
- **3–7 destinos planos de primer nivel:** **Barra de navegación superior (Top Nav)** es limpia y deja todo el ancho horizontal libre.
- **`>= 8` destinos de primer nivel** (o arquitectura SaaS con subniveles/workspaces): **Left Sidebar colapsable** con agrupación por categorías (4–6 bloques) para evitar saturación horizontal, *wrapping* en dos líneas y sobrecarga de decisión (Ley de Hick).

---

## 7. Skill Determinista: Proporción Espacial, Espaciado Interno y Separación `Label + Icon` (`control-proportion`)

**Pregunta:** ¿Los dropdowns, selects, botones e inputs tienen proporciones equilibradas y una separación óptica correcta entre borde, texto e ícono/chevron?

### Reglas Medibles
- **Ícono / chevron pegado al borde (`edgeGapPx < 10px` o asimetría izquierda/derecha `>= 6px`):** En dropdowns y controles con ícono/chevron (ej. `"Todos"` con `16px` de margen izquierdo y el chevron `v` a solo `4px` del borde derecho), el ícono queda visualmente ahogado contra el borde. Exigir `>= 12px` de respiro entre ícono/chevron y el borde (y simetría óptica izquierda/derecha).
- **Separación `label + icon` apretada (`iconTextGapPx < 6px`):** Cuando un botón, chip o dropdown combina ícono y texto, mantener un `gap` explícito de `8px` (`0.5rem`, mínimo `6px`) entre ícono y etiqueta.
- **Dropdown/Select sobre-estirado:** Si un `<select>` o dropdown custom mide `>= 220px` de ancho pero su etiqueta visible (y la opción más larga en `<select>`) ocupa `< 34 %` del ancho interno (dejando `>= 130px` de vacío muerto entre texto y chevron `v`), ajustar el ancho al contenido real (`min-width` + `max-width` o `fit-content` con holgura controlada).

---

## 8. Skill Determinista: Alineación de Componentes con el Mismo Propósito (`peer-alignment`)

**Pregunta:** ¿Los controles y tarjetas que cumplen una misma función dentro de una barra o fila comparten eje vertical, altura y línea base?

### Reglas Medibles
- **Controles de filtro/búsqueda y acciones en una misma barra:** Si dos controles hermanos en la misma franja horizontal (ej. `FILTRADO POR` a la izquierda y `Buscar tickets` a la derecha, o botones de cabecera) difieren `> 6px` en su eje vertical central o `>= 6px` en altura, se rompe la Ley de Continuidad/Alineación (Gestalt).
- **Tarjetas KPI / métricas en una misma fila:** Si una tarjeta rompe el valor principal en 2 líneas (ej. `"4,8 días hábiles"`) mientras sus hermanas están en 1 línea (desalineando la línea base o el divisor interno), separar valor numérico grande + unidad secundaria en texto menor o usar `white-space: nowrap` con escala tipográfica consistente.

---

## 9. Skill Determinista: Prevención de Truncamiento de Texto (`truncation-guard`)

**Pregunta:** ¿Hay textos clave (asuntos de tabla, títulos, botones, pestañas o etiquetas) cortándose con `...` o recortados por `overflow: hidden`?

### Reglas Medibles
- Medición real en DOM: `el.scrollWidth > el.clientWidth + 2` (truncamiento horizontal) o `el.scrollHeight > el.clientHeight + 3` (recorte vertical).
- **Decisión:** En columnas principales de tablas (ej. *Asunto*, *Descripción*, *Cliente*) priorizar ancho proporcional o permitir 2 líneas legibles (`white-space: normal`); si el truncamiento es inevitable, exigir siempre tooltip accesible (`title` / popover al foco) o expansión de fila. Nunca truncar textos de botones, tabs o navegación.

---

## 10. Skill Determinista: Consistencia Geométrica e Identidad entre Variaciones (`variant-consistency`)

**Pregunta:** ¿Las instancias de un mismo componente (ej. `"Salir"`, `"Configurar"`, `<header>`) son 100 % iguales entre todas las vistas, y los componentes de una misma familia (botones, inputs/selects, badges, tabs) mantienen coherencia visual entre pantallas?

### Reglas Medibles
- **Identidad exacta de un mismo componente entre vistas:** Si el mismo botón/control/header aparece en 2+ vistas, debe conservar idéntico `border-radius`, altura (`delta < 5px`), `font-size` (`delta < 2px`), `padding` horizontal (`delta < 12px`) y colores de fondo/borde.
- **Coherencia de familia entre vistas:** Aunque cambie la etiqueta (`"Guardar"` en una vista vs. `"Exportar"` en otra), los botones, inputs, badges y tabs de un mismo proyecto no deben mezclar forma rectangular redondeada con pill ni presentar alturas desproporcionadas entre vistas.
- **Decisión:** Unificar tokens (`--radius-control`, `--control-height-md`, `--btn-padding-x`) en componentes reutilizables compartidos para todas las vistas.

---

## 11. Skill Determinista: Conectividad y Viaje Bidireccional entre Vistas (`view-connectivity`)

**Pregunta:** ¿Todas las rutas y vistas pertenecientes a un mismo proyecto son inspeccionadas y ofrecen formas claras de viajar de una a otra (incluyendo retorno al origen)?

### Reglas Medibles
- **Cobertura exhaustiva:** Sembrar todas las rutas estáticas + SPA descubiertas (hasta 25 vistas por defecto) e inspeccionar también sub-vistas en pestañas cliente (ej. `Tablero` ↔ `Tickets` bajo la misma URL).
- **Conectividad bidireccional:** Verificar mediante BFS directo e inverso que no existan:
  1. **Páginas huérfanas** sin enlace entrante desde la navegación.
  2. **Callejones sin salida (`dead ends`)** sin enlaces de salida.
  3. **Trampas unidireccionales (`cannotReturnToEntry`)** donde se puede entrar y moverse entre 2 sub-vistas pero nunca regresar al inicio ni al resto del proyecto.
  4. **Islas desconectadas (`disconnectedViewPairs`)** donde dos vistas del mismo proyecto no tienen camino de navegación para viajar entre sí.
- **Decisión:** Compartir un shell de navegación global persistente (header/sidebar/tabs) y breadcrumbs con retorno en todas las pantallas del proyecto.
