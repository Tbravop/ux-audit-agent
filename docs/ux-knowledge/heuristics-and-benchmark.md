# Heurísticas de Usabilidad, Severidad y UX Benchmark

## 1. Las 10 Heurísticas de Jakob Nielsen (criterios auditables en web)

| # | Heurística | Regla técnica | Señales de cumplimiento | Señales de incumplimiento (hallazgos) |
| --- | --- | --- | --- | --- |
| **N1** | **Visibilidad del estado del sistema** | Informar en tiempo razonable qué ocurre, dónde está el usuario, de dónde viene y hacia dónde puede ir. | Indicadores/barras de carga, `aria-busy`, breadcrumbs, indicadores de paso en checkout/wizard, ítem activo resaltado en el menú, confirmación tras enviar. | Silencio tras acción asíncrona o fallo crítico (ej. pago/compra), ausencia de feedback de éxito o sin marca visual de ubicación actual. |
| **N2** | **Relación entre el sistema y el mundo real** | Usar lenguaje y conceptos familiares al usuario, siguiendo convenciones reales y orden lógico. | Datepickers tipo calendario estándar, íconos convencionales claros (papelera para eliminar), idioma coherente con el usuario. | Mezclar idiomas sin contexto en un mismo flujo, exponer jerga técnica o códigos internos en la interfaz. |
| **N3** | **Control y libertad del usuario** | Proveer salidas de emergencia rápidas para revertir estados no deseados sin diálogos innecesarios (`Undo`/`Redo`). | Botón *Deshacer* tras acciones reversibles, eliminar ítems del carrito, edición rápida, retorno directo en paginación/flujos. | Diálogos modales intrusivos donde basta un *Undo*, callejones sin salida (*dead ends*) sin retorno. |
| **N4** | **Consistencia y estándares** | Mantener uniformidad en terminología, patrones de navegación y apariencia visual de controles en todo el producto. | Un mismo ícono siempre ligado a la misma acción, botones y enlaces uniformes, patrones estándar (ej. menú móvil reconocible). | Sinónimos inconsistentes para una misma acción (*Eliminar* / *Borrar* / *Quitar*), botones en un formulario sin jerarquía clara entre CTA primario y secundario. |
| **N5** | **Prevención de errores** | Eliminar condiciones propensas a error, informar requisitos antes de enviar y confirmar antes de acciones destructivas. | Validación inline en tiempo real, requisitos de contraseña visibles antes del envío, autocompletado, confirmación explícita en acciones irreversibles. | Incluir botón **"Limpiar" / "Reset"** en formularios web (debe eliminarse), omitir reglas de validación hasta después del envío. |
| **N6** | **Reconocimiento en vez de recordación** | Mantener visibles objetos, acciones, filtros y contexto relevante para minimizar la carga de memoria. | Parámetros de búsqueda activos visibles sobre resultados con opción de editar, previsualizaciones (ej. fuentes/colores), historial reciente. | Obligar a recordar datos ingresados en pasos previos o elegir opciones sin contexto ni previsualización. |
| **N7** | **Flexibilidad y eficiencia de uso** | Servir a novatos y expertos mediante aceleradores, filtros avanzados o atajos en tareas frecuentes. | Filtros avanzados, operadores de búsqueda opcionales, accesos directos o menú lateral a subcategorías. | Rutas rígidas de un solo camino sin filtros ni atajos para usuarios recurrentes. |
| **N8** | **Estética y diseño minimalista** | Mostrar solo lo esencial para el objetivo de cada pantalla, eliminando ruido visual ("menos es más"). | Foco claro en la tarea principal, jerarquía limpia, espacios negativos para descanso visual. | Pantallas sobrecargadas con exceso de bloques, enlaces o ruido visual que compiten con la tarea principal. |
| **N9** | **Ayudar a reconocer, diagnosticar y recuperarse de errores** | Mensajes en lenguaje humano claro (nunca códigos técnicos crípticos), indicando causa exacta y solución concreta. | Errores inline que señalan exactamente qué campo falló y cómo corregirlo; páginas 404 con salida clara hacia inicio/búsqueda. | Códigos crípticos expuestos al usuario (ej. `Inc 3471 (F063)`), errores genéricos sin acción de recuperación o 404 sin retorno. |
| **N10** | **Ayuda y documentación** | Proveer ayuda fácil de localizar, concisa y orientada a pasos accionables en el contexto de uso. | Centro de ayuda buscable, onboarding breve, FAQs, íconos de ayuda contextual (`?`) junto a controles complejos. | Documentación oculta o manuales extensos imposibles de escanear en el momento de la duda. |

---

## 2. Escala de Severidad de Nielsen (0–4) y mapeo a `ux-audit-agent`

| Nivel Nielsen | Clasificación | Criterio de decisión | Mapeo sugerido en `SeveritySchema` |
| --- | --- | --- | --- |
| **0** | Sin problema de usabilidad | Cumple completamente la heurística o criterio. | *(Sin hallazgo / `pass`)* |
| **1** | Problema estético | No requiere corrección salvo que sobre tiempo en el proyecto. | `low` |
| **2** | Problema menor de usabilidad | Corregirlo tiene baja prioridad. | `medium` |
| **3** | Problema mayor de usabilidad | Importante resolver; requiere prioridad alta. | `high` |
| **4** | Catástrofe de usabilidad | Cambio imperativo; puede provocar abandono del flujo o impedir completar la tarea. | `critical` |

*(También es válida una variante 0–5 donde el valor máximo señala bloqueo determinante contra los objetivos del proyecto).*

---

## 3. Pautas heurísticas complementarias

### Checklist de Deniese Pierotti (Xerox Corporation — formato `Yes / No / N/A + Comments`)
Controles técnicos especialmente útiles para flujos interactivos y aplicaciones complejas:
- Facilidad para recordar tareas de baja frecuencia.
- Facilidad para cambiar/reorganizar vistas o ventanas superpuestas.
- El sistema espera una señal explícita del usuario antes de procesar tras completar la entrada.
- Soporte de *type-ahead* en menús o listas extensas.
- Confirmación previa ante comandos con consecuencias drásticas o destructivas.
- Existencia de **Undo** a nivel de acción individual, entrada de datos y grupo de acciones.

### Otras referencias metodológicas
- **8 Reglas de Oro de Ben Shneiderman:** base complementaria para construir pautas personalizadas (consistencia, atajos, feedback informativo, cierre de diálogos, manejo simple de errores, reversión fácil de acciones, control interno del usuario y reducción de carga de memoria a corto plazo).
- **10 Principios de Dieter Rams:** diseño comprensible, honesto, discreto, útil y minimalista (autoexplicativo sin manuales).
- **Pautas contextuales:** Yusef Hassan Montero (2003), Gobierno de Chile (portales/sistemas internos) y Daniel Torres Burriel (2009) — seleccionar criterios según interfaz, dispositivo y contexto.

---

## 4. Flujo estándar de Evaluación Heurística (EH)

Detecta aproximadamente **~80 % de los problemas comunes de usabilidad** a bajo costo y debe repetirse semestral o anualmente para medir evolución:
1. **Definir pauta:** elegir entre **5 y 10 criterios** (menos de 5 resta rigor; más de 10 sobrecarga al evaluador) en formato checklist (`Sí / No / N/A + evidencia + severidad 0–4`).
2. **Evaluadores:** en auditoría humana, 3 a 5 expertos con conocimiento del dominio bajo instrucciones idénticas (en auditoría asistida, simular recorrido completo por flujo + validación determinista).
3. **Primera pasada (exploración libre):** entender alcance, modelos mentales, JTBD y elementos clave del sistema.
4. **Segunda pasada (inspección sistemática):** evaluar cada elemento contra la pauta y asignar severidad (0–4).
5. **Consolidación y priorización:** agrupar hallazgos y proponer mejoras concretas (sin rediseñar desde cero innecesariamente).

---

## 5. Flujo de UX Benchmark (6 pasos)

Útil para comparar un producto contra referentes directos/indirectos (recomendado: **5 a 10 competidores**, p. ej. 6 directos + indirectos, o 3–5 referentes clave):

1. **Definir objetivos y alcance:** decidir qué medir y a quién (complementar con FODA; evitar acumular métricas sin foco).
2. **Seleccionar referentes:** directos, indirectos e ideales.
3. **Evaluar dos dimensiones de principios:**
   - **Principios Estratégicos:** Modelo de funcionamiento, Propuesta de valor, Originalidad, Flujo de conversión/compra y Engagement.
   - **Principios Higiénicos:** Simplicidad (organización y acceso), Experiencia de usuario (fluidez y coherencia), Diseño (identidad al servicio de la función) y Coherencia (visual, de componentes y navegación).
4. **Atributos operativos a auditar:** registro/acceso/recuperación de contraseña, flujo principal de compra/conversión, buscador, filtros, comparadores, reseñas/credibilidad, promociones/cupones, velocidad de carga, número de pasos hasta información clave, tono del lenguaje, ausencia de bugs, claridad de contenido y coherencia gráfica.
5. **Puntuar en matriz comparativa:**
   - **Matriz binaria (`1 / 0`):** cumplimiento por enunciado y total por columna.
   - **Escala `0–10`:** `0–3` no logrado · `4–5` insuficiente · `6–7` aprobado · `8–10` buenas prácticas (promediando Estratégicos e Higiénicos).
6. **Priorizar y medir:** clasificar recomendaciones con matriz **Impacto vs. Esfuerzo** (*Quick wins* = alto impacto / bajo esfuerzo; *Proyectos mayores* = alto impacto / alto esfuerzo) o semáforo de implementación (fácil / media / difícil) y medir impacto tras implementar.
