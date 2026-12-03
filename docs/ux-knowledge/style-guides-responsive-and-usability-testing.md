# Guías de Estilo, Diseño Responsive y Tests de Usabilidad

## 1. Guías de Estilo, Grillas, Librerías de Componentes y Hand-off

### Reglas obligatorias de una guía de estilo web
Una guía de estilo define el lenguaje visual y técnico del producto después de aprobar los wireframes y antes de diseñar las pantallas finales:
- **4 atributos obligatorios:** intuitiva, sencilla, netamente informativa y **compatible con estándares CSS** (cero ambigüedad ni interpretaciones subjetivas).
- **Centralización:** los tokens y estilos deben centralizarse para que cualquier cambio se propague automáticamente sin editar vista por vista.

### 5 elementos obligatorios a documentar y auditar

| Elemento | Qué debe especificar |
| --- | --- |
| **Paleta cromática** | Colores principales, secundarios, neutros y variaciones, códigos exactos (HEX/RGB), reglas de uso y niveles de saturación/luminosidad. |
| **Tipografías** | Familias, escala jerárquica, tamaños, pesos, interlineado, colores, reglas de carga y ejemplos de contexto de uso. |
| **Botones y navegación** | Combinación tipografía + color y **todos los estados interactivos**: normal, `hover`, activo/seleccionado, `focus` e inactivo/`disabled`; flechas, breadcrumbs, menús y submenús. |
| **Imágenes** | Tamaños, proporciones, convivencia en pantalla y tratamientos gráficos por contexto (destacada, galería, tarjetas, footer). |
| **Componentes específicos** | Tablas, fichas/cards, modales, tooltips, calendarios, gráficos, inputs y bloques de contenido propios del dominio. |

### Grillas (*Layout Grid*) y consistencia estructural
- **Elementos de grilla:** *Margins* (márgenes exteriores), *Columns / Rows* (ejes vertical/horizontal), *Gutter* (canaletas uniformes entre columnas/filas) y *Modules* (intersecciones).
- **Estándares de referencia:**
  - **Desktop:** `12 columnas` (o 16/24 en pantallas anchas), `Stretch`, `Gutter 16–20px`.
  - **Tablet:** `12 columnas`, `Stretch`, `Margin 32–36px`, `Gutter 16px`.
  - **Mobile:** `4 columnas`, `Stretch`, `Margin 20px`, `Gutter 20px`.
- **Librerías y nomenclatura:** trabajar con componentes reutilizables alineados a la lógica real de HTML/CSS/JS; usar nomenclatura jerárquica con `/` (ej. `Botón / Login / Activo`, `Botón / Login / Hover`, `Botón / Login / Inactivo`) y prefijos cortos en minúscula con guiones para vistas/marcos.
- **Hand-off formal a desarrollo:** entregar especificaciones CSS, dimensiones, *constraints* y estados completos para evitar divergencias entre diseño y front-end (*product drift*) o botones/flujos fuera de la arquitectura definida.

---

## 2. Diseño Responsive y Criterios Auditables en Móvil

### Principios obligatorios
- **Base única HTML/CSS:** adaptar tipografía, imágenes y navegación según el viewport en lugar de mantener sitios móviles separados (mayor mantenibilidad, cobertura multidispositivo y mejor SEO sin contenido duplicado).
- **Mobile First:** diseñar primero para pantalla pequeña y escalar hacia escritorio para priorizar contenido esencial y evitar sobrecarga.
- **Grillas fluidas y orden *wrap*:** dimensionar en unidades relativas/porcentajes (evitar anchos fijos que generen *horizontal overflow*); organizar módulos cerrados que se apilen verticalmente en orden lógico al reducirse el ancho.
- **Imágenes flexibles:** archivos optimizados sin anchos/altos rígidos que desborden o distorsionen el contenedor.
- **Legibilidad sin zoom:** tamaños de texto legibles directamente en móvil aunque aumente el scroll vertical.

### Dispositivos y resoluciones de referencia

| Formato | Resoluciones típicas de validación | Grilla base |
| --- | --- | --- |
| **Mobile** | `375×667`, `390×844`, `414×736` | 4 cols · Margin 20 · Gutter 20 |
| **Tablet** | `768×1024`, `834×1112`, `1024×1366` | 12 cols · Margin 32–36 · Gutter 16 |
| **Desktop** | `1280×720`, `1366×768`, `1440×900`, `1440×1024` | 12 cols · Gutter 16–20 |

### Ergonomía móvil y antipatrones a detectar en auditoría
- **Zona del pulgar (*Thumb Zone*):** aproximadamente 49 % usa el móvil con una mano, 36 % acunado y 15 % con ambas; las acciones frecuentes y navegación principal deben ubicarse al alcance natural del pulgar con áreas táctiles cómodas (`≥ 44×44px`).
- **Evitar modales bloqueantes en móvil:** los modales suelen fallar en pantallas pequeñas (colisionan con el teclado virtual, generan scrolls anidados o recortan acciones); sustituir por vistas dedicadas, paneles deslizables (*bottom sheets*) o componentes inline.
- **Cero dependencia de `:hover`:** en pantallas táctiles no existe *hover*; ocultar acciones críticas o información (*"ver más"*, botones de edición en filas, tooltips clave) exclusivamente bajo `:hover` bloquea al usuario móvil.
- **Navegación móvil adaptada:** barra superior (*App Bar*) fija con acciones priorizadas, soporte de orientación vertical/horizontal y *footers* con menús colapsables/expandibles.
- **Rendimiento móvil:** no descargar recursos pesados de escritorio en móvil (alto riesgo de abandono).

---

## 3. Tests de Usabilidad (Validación Empírica)

La usabilidad es empírica y busca **mejorar el diseño**, no solo enumerar fallos. Combinar tests **cualitativos** (descubren problemas y el *por qué* con pocos usuarios) con **cuantitativos** (miden rendimiento, conversión y ROI con muestras grandes).

### Modalidades de test y cuándo aplicarlas

| Tipo | Propósito técnico | Consideraciones clave |
| --- | --- | --- |
| **Moderados / Pautados** | Un moderador asigna tareas y observa el uso en prototipo o producto real (laboratorio o guerrilla). | Alta riqueza cualitativa; el moderador observa sin dirigir. |
| **Remotos no moderados** | El usuario completa el guion desde su propio equipo/móvil sin supervisión en vivo. | Mayor alcance simultáneo, pero mayor tasa de abandono; exige guion y prototipo muy claros. |
| **Think Aloud** | El participante verbaliza sus pensamientos en voz alta mientras ejecuta cada tarea. | El observador **nunca** debe responder ni guiar hacia la solución. |
| **Primer clic (*First Click*)** | Mide dónde hace clic primero el usuario ante una tarea sobre una captura o prototipo. | Evalúa claridad de rotulado, enlaces y jerarquía visual. |
| **Test A/B** | Compara dos variantes (o multivariante) con cambios acotados para medir conversión/efectividad. | Requiere **muestra masiva** (no es válido con 5 usuarios). |
| **Pruebas Beta** | Validación con usuarios reales sobre versión candidata previa al lanzamiento. | Detecta errores de carga y compatibilidad entre navegadores/dispositivos. |

### Tamaño de muestra: regla de los 5 usuarios y sus límites
- **Regla base (Nielsen):** **5 usuarios** por ronda cualitativa detectan ~**85 %** de los problemas de usabilidad; es más efectivo ejecutar **múltiples rondas iterativas** (ej. 3 rondas de 5 corrigiendo entre medio) que 1 sola ronda de 15.
- **Matiz (Faulkner):** subir a **10 usuarios** eleva el promedio detectado a ~**95 %** (mínimo ~82 %).
- **Cuándo NO basta con 5 usuarios:**
  - Perfiles heterogéneos o contextos/dispositivos distintos (separar muestras por segmento/dispositivo).
  - Errores infrecuentes de alta severidad.
  - Comparaciones estadísticas cuantitativas entre diseños (usar Test A/B con muestra estadísticamente significativa).

### Diseño de guiones, métricas y reporte obligatorio
- **Proporción tareas / preguntas:** media recomendada de **1 tarea por cada 1,75 preguntas** (ej. 7 preguntas → al menos 4 tareas); mantener la entrevista inicial en **menos de 10 preguntas básicas**.
- **Redacción (Escenarios vs. Órdenes):** formular tareas como **escenarios realistas y contextuales**, nunca como órdenes que revelen etiquetas literales ni induzcan la ruta.
- **Preparación (8 pasos):** (1) objetivos, (2) formato, (3) cuota con margen por ausencias, (4) reclutamiento del perfil real, (5) tareas alineadas, (6) prueba piloto, (7) métricas y (8) criterios de evaluación a priori.
- **Métricas de usabilidad clave:**
  - **Tiempo:** duración por tarea y tiempo total acumulado.
  - **Efectividad y abandono:** % de éxito (sin dificultad vs. con dificultad) y tasa de abandono por paso.
  - **Interacción:** número de clics (incluyendo precisión del primer clic) y acciones completadas.
- **Estructura obligatoria del informe de usabilidad (7 secciones):**
  1. Tipo de test (papel/digital, presencial/remoto).
  2. Cantidad de participantes.
  3. Perfil y características de los usuarios.
  4. Listado de tareas evaluadas.
  5. Evidencias visuales/capturas de la experiencia.
  6. Conclusiones (errores frecuentes agrupados por tarea).
  7. Recomendaciones accionables (**al menos una propuesta de mejora por cada conclusión/problema detectado**).
