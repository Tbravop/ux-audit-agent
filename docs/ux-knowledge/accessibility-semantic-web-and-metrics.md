# Accesibilidad, Web Semántica / Diseño Agéntico y Métricas UX

## 1. Web Semántica y Diseño Agéntico (3 capas)

Una interfaz robusta debe ser operable de forma fiable tanto por personas (incluyendo tecnologías de asistencia) como por agentes de software que navegan sobre la estructura del documento en lugar de adivinar píxeles.

### Las 3 capas obligatorias
1. **Capa 1 — HTML nativo semántico:** usar siempre el elemento nativo adecuado antes de recurrir a ARIA: `<button>`, `<a href>`, `<nav>`, `<header>`, `<main>`, `<footer>`, `<label for>`, `<form>`, `<h1>`–`<h6>` en orden jerárquico y listas/tablas reales.
2. **Capa 2 — WAI-ARIA (complemento, nunca parche):** exponer roles, nombres accesibles y estados dinámicos (`aria-expanded`, `aria-selected`, `aria-disabled`, `aria-current="page"`, `aria-busy`, `role="alert"` / `aria-live`).
   - **Primera regla de ARIA (W3C):** si existe un elemento HTML nativo con la semántica y comportamiento requeridos, úsalo en lugar de añadir atributos ARIA a un `<div>`/`<span>`. El uso incorrecto de ARIA introduce más errores de accesibilidad que no usarlo.
3. **Capa 3 — Datos estructurados (Schema.org):** describir entidades clave (productos, eventos, organizaciones, artículos, precios, disponibilidad, horarios, condiciones) para consumo semántico confiable.

### Fallos frecuentes que rompen accesibilidad y operabilidad agéntica
- Controles interactivos construidos con `<div onclick>` sin rol ni foco de teclado.
- Inputs de formulario sin `<label>` asociado.
- Botones solo con ícono sin nombre accesible (`aria-label` o texto oculto visualmente).
- Enlaces vacíos o genéricos (*"clic aquí"*, *"ver más"*, *"aquí"*) que pierden sentido fuera de contexto.
- Cambios de estado solo por CSS/clase visual sin reflejar `aria-expanded`, `aria-checked`, `aria-pressed` o `aria-current`.

### Validación recomendada en auditoría en vivo
- Inspeccionar el **árbol de accesibilidad** en navegador real (p. ej. instantánea de accesibilidad en Playwright) verificando que cada control interactivo exponga **rol + nombre accesible + estado**, reservando inspección puramente visual/píxeles para canvas, mapas, WebGL o gráficos complejos.

---

## 2. Accesibilidad WCAG 2.0 (Nivel AA) y Diseño Inclusivo / Cognitivo

### Controles técnicos WCAG esenciales
- **Contraste y color (1.4.1 / 1.4.3):** mínimo `4.5:1` en texto normal y `3:1` en texto grande; nunca depender solo del color para comunicar estado o enlace; mantener visibilidad en modo de alto contraste.
- **Teclado y foco (2.1.1 / 2.4.7):** todo control operable por teclado con foco visible; al abrir un modal (siempre disparado por el usuario), mover el foco al interior del modal, atraparlo mientras esté abierto y permitir cierre con `Escape`, botón `X` o clic exterior devolviendo el foco al disparador.
- **Encabezados y zoom:** jerarquía secuencial real (`h1` → `h2` → `h3`), nunca simular títulos solo con negrita o tamaño; el texto debe escalar al **200 %** sin romper lectura ni ocultar contenido.
- **Imágenes y `alt` (1.1.1):**
  - Imágenes informativas/funcionales: `alt` equivalente y conciso (**máximo 125 caracteres**), sin prefijos redundantes (*"imagen de..."*) ni repetir el pie de foto adyacente.
  - Gráficos/diagramas complejos: añadir descripción extendida adyacente.
  - Imágenes puramente decorativas: `alt=""` vacío para omitirlas en lectores de pantalla.
- **Enlaces y tablas:** enlaces autoexplicativos; avisar explícitamente si abren en nueva pestaña (ej. texto accesible o indicador de nueva pestaña); tablas de datos con `<caption>`, encabezados `<th scope="col|row">` y sin celdas combinadas/divididas que rompan la lectura lineal.
- **Multimedia (1.2):** transcripción completa para audio (hablantes + sonidos relevantes), subtítulos sincronizados (*captions*) para video con audio y audiodescripción cuando la información visual crítica no esté narrada.

### Diseño Inclusivo y Accesibilidad Cognitiva
- **Principios de Diseño Inclusivo (Microsoft):** (1) reconocer la exclusión (desajuste persona–experiencia), (2) aprender de la diversidad humana y (3) resolver para un caso específico extendiendo el beneficio a todos.
- **Neurodivergencia y carga cognitiva:** el modo oscuro por sí solo **no** equivale a accesibilidad cognitiva. Diseñar interfaces predecibles, con baja carga cognitiva, foco claro, progresión guiada y opciones flexibles (*Diseño Universal para el Aprendizaje — UDL*) que se adapten a distintas formas de procesar información y completar tareas.

---

## 3. Métricas UX, Metodología FOP y Customer Journey

### Framework HEART (Google) + Goal–Signal–Metrics
Conecta objetivos de experiencia con datos cuantitativos (comportamiento) y cualitativos (percepción):

| Dimensión | Qué mide | Ejemplos de Señales / Métricas |
| --- | --- | --- |
| **Happiness** | Actitud, satisfacción, facilidad percibida y estética. | NPS, CSAT, calificaciones, sentimiento cualitativo. |
| **Engagement** | Nivel, frecuencia e intensidad de uso por usuario. | Sesiones/semana, acciones clave completadas, profundidad de uso. |
| **Adoption** | Nuevos usuarios que adoptan un producto o funcionalidad en un período. | Nuevas cuentas activadas, % de usuarios que usan la función X. |
| **Retention** | Usuarios que regresan y siguen activos en períodos posteriores. | Tasa de retención a 7/30 días, tasa de abandono (*churn*). |
| **Task Success** | Eficiencia, efectividad y tasa de error en tareas críticas. | Tasa de éxito de tarea, tiempo por tarea, cantidad de clics, tasa de errores. |

*Estructura operativa:* **Goal** (objetivo por dimensión) → **Signal** (comportamiento/cambio observable) → **Metric** (indicador cuantificable en un periodo).

### Fórmulas exactas de medición UX

| Métrica | Escala / Segmentación | Fórmula | Uso principal |
| --- | --- | --- | --- |
| **NPS** (*Net Promoter Score*) | `0–10`: Detractores (`0–6`), Pasivos (`7–8`), Promotores (`9–10`) | `NPS = % Promotores - % Detractores` | Lealtad y recomendación (ideal 1–2 preguntas; máx. 5). |
| **CSAT** (*Customer Satisfaction*) | Escala `1–3`, `1–5`, `1–10` o estrellas/emojis | Promedio: `Σ puntuaciones / Total` · Porcentaje: `(Positivas / Total) × 100` | Satisfacción inmediata tras un flujo o interacción puntual. |
| **CES** (*Customer Effort Score*) | Escala de facilidad (ej. 5 niveles: *Muy fácil* a *Muy difícil*, excluyendo neutral) | `CES = % Fácil - % Difícil` | Esfuerzo percibido para completar una tarea (alta predicción de retención). |
| **KPI** | Vinculado a un punto de contacto (*touchpoint*) | `Cifra + Métrica + Tiempo + Detalle` | Metas de negocio verificables (ej. `+5 % tasa de conversión mensual en checkout móvil`). |

### Metodología FOP (5 etapas) y cruce con Customer Journey (CJM)
- **FOP:** (1) Definir objetivos con el equipo → (2) Consolidar en matriz y aprobar → (3) Asociar *touchpoints* a objetivos → (4) Definir KPIs y medición → (5) Monitorear y optimizar.
- **Cruce con el embudo del Customer Journey:**
  - *Descubrimiento:* Visibilidad → Alcance (CPM / impresiones).
  - *Consideración:* Adquisición → Tráfico cualificado (CPC / sesiones).
  - *Preferencia:* Compromiso → Engagement (tasa de engagement / interacción).
  - *Acción:* Conversión → Ventas o Leads (CPA / CPL / tasa de éxito).
  - *Fidelización:* Retención y recomendación → Satisfacción / NPS / valor en ciclo de vida (LTV).
- **Regla de validación cualitativa:** en pruebas de usabilidad moderadas (protocolo *Think Aloud*), **5 usuarios** suelen bastar para detectar la mayoría de los problemas graves; redactar tareas como **escenarios realistas** (no órdenes literales de interfaz) con una proporción aproximada de **1 tarea por cada 1,75 preguntas**.
