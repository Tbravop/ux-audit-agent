# Arquitectura de Información, Card Sorting, Tree Testing y Flujos

## 1. Arquitectura de Información (AI)

### Esquemas de organización
- **Exactos:** alfabético (hoy mayormente reemplazado por búsqueda), cronológico y geográfico.
- **Ambiguos:** por tópico/tema, por tarea del usuario y por audiencia.
- Los patrones de organización deben reflejar relaciones conceptuales claras para el usuario (por ejemplo, agrupar por función/tarea de uso en lugar de por estructura interna de la empresa).

### Categorización, taxonomía y rotulado (*labeling*)
- **Sostenibilidad:** en taxonomías por tópicos, las categorías deben contemplar tanto los contenidos actuales como el crecimiento futuro, evitando categorías cajón de sastre (*"Otros"*, *"Varios"*, *"General"*).
- **Validación obligatoria:** toda categorización propuesta desde el negocio debe validarse con usuarios reales (Card Sorting / Tree Testing).
- **Rotulado y marca:** las etiquetas de vínculos y secciones están ligadas al branding; un rotulado ambiguo o inconsistente daña la confianza y aumenta la fricción.
- **Vocabularios documentales:** distinguir **indización** (múltiples palabras clave que describen temas de un contenido) de **clasificación** (un único término principal que define la categoría primaria del recurso).

### Tres niveles de navegación
La navegación debe permanecer siempre disponible e indicar en todo momento **dónde estoy, adónde puedo ir y cómo volver**:
1. **Navegación Global:** barra principal persistente con jerarquía primaria y secundaria.
2. **Navegación Local:** subsecciones, filtros o preferencias dentro de un área concreta.
3. **Navegación Contextual:** enlaces integrados dentro del contenido (botones, tarjetas, títulos, relaciones cruzadas por afinidad).

### Sistemas de búsqueda
- **Búsqueda exploratoria:** el usuario compara opciones y descarta sin conocer de antemano el ítem exacto (requiere facetas, filtros visibles y buena previsualización).
- **Búsqueda exhaustiva:** necesidad específica donde el usuario debe evaluar precisión y detalle en los resultados.

### Errores críticos de AI a detectar en auditorías
- Contenido sin estructura ni jerarquía escaneable.
- Navegación confusa donde **no se resalta la opción activa en el menú**, incluso existiendo breadcrumbs.
- Exceso de categorías o elementos en la navegación principal (sobrecarga cognitiva).
- Usuarios incapaces de encontrar información clave o páginas 404 sin rutas de retorno.

---

## 2. Card Sorting y Tree Testing

| Modalidad | Dinámica | Cuándo aplicarla | Muestra recomendada |
| --- | --- | --- | --- |
| **Abierto (*Open*)** | Los usuarios agrupan tarjetas libremente y nombran las categorías según su modelo mental. | Al iniciar un proyecto o crear una nueva AI para descubrir taxonomía y rotulado. | **15 personas en vivo** o **20–30 en remoto** (+ **2 usuarios en prueba piloto**). |
| **Cerrado (*Closed*)** | Los usuarios clasifican tarjetas dentro de categorías predefinidas. | Al validar cambios de rotulado o ubicar nuevos contenidos en una estructura existente. | 15 en vivo / 20–30 en remoto. |
| **Híbrido** | Categorías base predefinidas + libertad de crear nuevos grupos o descartar. | Al validar una AI existente dejando abierta la creación/eliminación de categorías. | 15 en vivo / 20–30 en remoto. |
| **Inverso (*Tree Testing*)** | El usuario intenta completar tareas navegando únicamente por el árbol de texto (sin diseño visual). | Para validar rutas, profundidad y detectar pasos confusos o redundantes antes de diseñar UI. | 15 en vivo / 20–30 en remoto. |

### Flujo de ejecución y análisis
1. Definir objetivos de investigación y alcance.
2. Preparar el inventario de tarjetas (contenidos/funcionalidades representativas, claras y atómicas).
3. Ejecutar prueba piloto (2 personas) antes del despliegue completo.
4. Recolectar resultados en sesiones moderadas (observación cualitativa) o remotas (p. ej. Optimal Workshop).
5. Analizar cuantitativamente con:
   - **Matriz de similitud:** frecuencia con la que cada par de tarjetas fue agrupado en la misma categoría.
   - **Dendrograma:** porcentaje de acuerdo/agrupamiento jerárquico entre tarjetas.
   - En sesiones presenciales: tabular tarjetas en columna y categorías propuestas en fila, cruzando patrones con notas cualitativas.
6. Emitir propuesta accionable (*Antes vs. Después*) + plan de validación con *Tree Testing*.

---

## 3. Mapas de navegación, Wireframes, Wireflows y PiX

### Mapas de navegación
- Estructura en árbol invertido (página madre → páginas hijas) orientada a **comunicación del equipo, sentido para el usuario y proyección de crecimiento**.
- **Vocabulario visual (Jesse James Garrett):** distinguir páginas, documentos, pilas de páginas similares, **conectores condicionales** (línea discontinua cuando la ruta depende de una condición) y **flechas condicionales** (ej. acceso por rol/autenticación).
- **Traspaso a wireframes:** verificar que **cada página del mapa tenga una plantilla asignada** para no delegar decisiones de diseño de interfaz al desarrollo.

### Reglas estrictas de Wireframes
- **Color:** estrictamente en escala de grises / blanco y negro (color solo para anotaciones funcionales) para enfocar la revisión en *"funciona / no funciona"* y no en gustos estéticos.
- **Tipografía y contenido:** una única familia tipográfica neutra sin estilos de marca; priorizar contenido real (o *placeholder* que respete longitudes mínima y máxima reales).
- **Símbolos esquemáticos:** sin imágenes reales; usar rectángulo con `X` para fotografías, círculo con `i` para íconos, texto subrayado para enlaces y cajas blancas con borde negro para botones.
- **Estructura base:** `header` (logo y navegación principal), cuerpo de contenido y `footer` (navegación secundaria/terciaria, contacto).

### Wireflows
- Combinan wireframes con diagramas de flujo simplificados; ideales para **interacciones complejas donde el estado o contenido cambia dentro de pocas vistas** (SPAs, formularios dinámicos, modales, filtros).
- **Componentes obligatorios:** entradas y salidas, pasos diferenciados (*acción del usuario*, *acción del sistema*, *ruta alternativa*), conexiones (camino feliz y flujos alternos) y puntos de decisión.

### Partituras de Interacción (PiX)
Notación lineal por compases (1 compás = 1 vista/estado) útil para auditar flujos críticos entre mapa de navegación y UI:

| Capa | Separador | Qué modela |
| --- | --- | --- |
| **1. Capa de la Persona** | *(Superior)* | Intención, modelo mental, expectativas y estado emocional del usuario. |
| **Línea de interacción** | Línea punteada | Frontera entre persona e interfaz. |
| **2. Capa del Diálogo** | *(Central)* | Interfaz visible: **feedforward** (inputs, botones, selectores, pistas de acción) y **feedback** (respuestas visibles del sistema). |
| **Línea de visibilidad** | Línea continua | Frontera entre interfaz y backend invisible al usuario. |
| **3. Capa del Sistema** | *(Inferior)* | APIs, bases de datos, filtros, validaciones servidor, cargas de página y respuestas automáticas. |
