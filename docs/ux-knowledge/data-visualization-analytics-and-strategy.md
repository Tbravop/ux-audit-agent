# Visualización de Datos, Validación Estadística y Estrategia/Analítica en Vistas

Guía técnica para auditar si una vista o dashboard usa el **tipo de gráfico correcto**, presenta los datos **sin distorsiones estadísticas ni barreras de accesibilidad**, y expone **información útil y alineada** con los objetivos del negocio y la etapa del usuario.

---

## 1. Matriz de Selección del Gráfico Correcto

La elección de visualización debe responder estrictamente al **tipo de dato** (cualitativo/categórico vs. cuantitativo) y a la **pregunta principal** que la vista necesita responder:

| Tipo de dato / propósito | Visualización correcta | Reglas técnicas de uso |
| --- | --- | --- |
| **Cualitativo / categórico** (partes de un todo = 100 %) | **Gráfico circular (*Pie Chart*)** | Solo cuando las categorías son mutuamente excluyentes y **suman exactamente 100 %** (incluyendo residuales como *"Otros"* si aplica). Ideal para resúmenes breves de pocos segmentos, ordenados por tamaño. |
| **Cualitativo / categórico** (comparación o suma ≠ 100 %) | **Gráfico de barras** (vertical, horizontal, agrupado, apilado o **Pareto**) | Obligatorio en lugar de *pie chart* cuando las categorías superan o no alcanzan el 100 %, se superponen o faltan datos. En **Pareto**, ordenar de mayor a menor para acelerar la lectura. |
| **Cuantitativo temporal / evolución** | **Gráfico de líneas / Serie temporal** | Muestra cambios de una magnitud en el tiempo para detectar tendencias, estacionalidad o puntos de inflexión. |
| **Cuantitativo continuo en rangos** | **Histograma / Polígono de frecuencias** | Agrupa datos continuos en intervalos de clase contiguos (barras adyacentes de **igual ancho**) contra frecuencias absolutas o relativas. |
| **Distribución, dispersión, sesgo y atípicos** | **Diagrama de caja y bigotes (*Box Plot*)** | Resume mediana, cuartiles Q1/Q3 (IQR = 50 % central), asimetría y *outliers* (`< Q1 - 1.5·IQR` o `> Q3 + 1.5·IQR`). Preferible cuando la distribución está sesgada. |
| **Relación entre dos o más variables** | **Gráfico de dispersión / burbujas** | Evidencia correlaciones, agrupamientos y magnitudes relativas mediante posición y tamaño. |
| **Consulta operativa, exactitud o exportación** | **Tabla de datos (*Data Table*)** | Exige encabezados claros, ordenamiento por columna, filtros, búsqueda global, estrategia responsive (scroll horizontal controlado o colapso) y exportación (CSV/Excel/PDF). Al comparar grupos con totales distintos, mostrar **frecuencias absolutas junto a porcentajes**. |

---

## 2. Errores Visuales, Estadísticos y WCAG que Invalidan un Gráfico

Un auditor UX debe reportar como hallazgo cualquiera de estas fallas en dashboards o vistas analíticas:

1. **Pie chart inválido:** categorías no excluyentes (suman `> 100 %`), datos incompletos (`< 100 %`) o demasiadas porciones pequeñas ilegibles.
2. **Incompatibilidad con la variable:** usar histograma para variables categóricas (debe ser gráfico de barras), o barras de ancho desigual en un histograma sin ajustar escala.
3. **Escalas engañosas o ejes sin contexto:** cambiar escalas entre gráficos comparados lado a lado, ejes X/Y desproporcionados, ausencia de etiquetas/unidades de medida o gráficos sin título descriptivo.
4. **Cifras absolutas sin normalizar:** comparar conteos brutos entre poblaciones de distinto tamaño sin tasas o porcentajes relativos (induce decisiones erróneas).
5. **Datos anómalos o muestras sesgadas sin aclarar:** valores imposibles fuera de rango o muestras no representativas presentadas como conclusión general.
6. **Dependencia exclusiva del color (WCAG 1.4.1):** series o segmentos distinguibles solo por tono sin patrones, etiquetas directas ni contraste verificable en escala de grises / daltonismo.
7. **Sin alternativa textual (WCAG 1.1.1):** gráficos complejos sin `alt` ni resumen textual adyacente (o tabla accesible equivalente).
8. **Carencia de interactividad útil en paneles complejos:** ausencia de tooltips al explorar valores, leyendas conectadas a las series, filtros/zoom cuando el volumen lo exige o descarga de datos.

---

## 3. Auditoría de Información, Analítica y Estrategia en Vistas y Dashboards

Para verificar si la información mostrada en una vista es realmente la correcta (y no ruido o métricas de vanidad):

### A. Alineación estratégica (Clientes · Negocio · Contexto)
- Toda pantalla o dashboard debe responder a **objetivos de negocio definidos**; si no existen objetivos claros, la auditoría debe señalar la brecha antes de optimizar detalles visuales.
- En productos SaaS/B2B (CRM, ERP, analítica), el dashboard debe priorizar indicadores accionables que respalden decisiones sobre escenarios presentes y futuros (y evolución de valor del roadmap), no métricas aisladas sin contexto.

### B. Trazabilidad mediante FOP (Objetivos → Touchpoints → KPIs)
- **Regla auditable:** toda métrica visible en un dashboard y todo elemento interactivo clave debe vincularse a un **objetivo aprobado** y a un **touchpoint concreto** (formulario, CTA, flujo de compra, descarga). Si un bloque o KPI no responde a ningún objetivo definido, añade ruido cognitivo y desvía el foco.
- Formular KPIs verificables con la estructura `Cifra + Métrica + Tiempo + Detalle`.

### C. Analítica Web y Embudos (*Funnel Tracking*)
- **4 tipos de objetivos medibles:** Destino (URL alcanzada + embudo de pasos previos), Duración de sesión, Páginas/pantallas por sesión y Eventos (clics, descargas, acciones clave).
- **Cruce correcto Métricas × Dimensiones:** validar que los reportes crucen métricas cuantitativas (sesiones, vistas, conversiones, rebote, duración) con dimensiones relevantes (dispositivo, canal, landing, tipo de usuario) sin mezclar niveles incompatibles.
- **Embudos y caída (*Dropoff*):** medir abandono paso a paso y tasa de conversión (`[conversiones exitosas / sesiones] × 100`).
- **Regla cuantitativo + cualitativo:** la analítica responde el *"qué"* y *"dónde"* ocurre la caída, pero debe complementarse con investigación cualitativa y HEART (*Goal–Signal–Metrics*) para explicar el *"por qué"*.

### D. Pertinencia por etapa: Customer Journey Map (CJM) y Service Blueprint (SB)
- **Customer Journey Map:** comprobar que la vista muestre el contenido, los datos y los CTAs adecuados a la etapa real del usuario (*Descubrimiento → Consideración → Acción/Compra → Onboarding/Retención → Recomendación*), identificando puntos de dolor y fuga.
- **Service Blueprint (Frontstage vs. Backstage):** separar lo visible por el usuario (*frontstage*: interfaz, dashboard, mensajes) de los procesos internos que lo alimentan (*backstage*: APIs, pipelines, equipos). Permite diagnosticar si un problema visible en pantalla (datos desactualizados, campos faltantes, latencia o inconsistencias) nace en el diseño de interfaz o en una falla de datos/operación en el *backstage*.
