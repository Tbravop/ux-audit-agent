# Patrones Enterprise, Jerarquía Visual y Antipatrones Auditables

## 1. Interaction Design Patterns for Enterprises (6 categorías)

Estandarizar patrones reduce la carga cognitiva, acelera la curva de aprendizaje y previene inconsistencias en aplicaciones complejas:

| Categoría | Patrones clave | Reglas accionables para auditoría |
| --- | --- | --- |
| **1. User input** | *Form Fields, Rating Systems, Comments, Buttons* | **Formularios:** pedir solo datos estrictamente necesarios, etiquetas `<label>` claras, validación en tiempo real, pistas de formato, auto-fill, valores por defecto inteligentes y confirmación visual de campo válido. **Botones:** apariencia inequívoca de botón, microcopy de acción explícito, estado deshabilitado claramente diferenciado, jerarquía clara primario vs. secundario, estado *loading* en operaciones con latencia y nombre accesible ARIA si son solo ícono. **Ratings/Comments:** operables por teclado, texto + ícono, jerarquía de respuestas y contador de caracteres cuando hay límite. |
| **2. Data display** | *Data Tables, Pie Charts, Graphs, Lists* | **Tablas:** ordenamiento por columna, filtros, búsqueda global, estrategia responsive (scroll horizontal controlado o colapso de columnas) y exportación (CSV/Excel/PDF). **Gráficos:** contraste cromático y patrones diferenciables, ejes etiquetados con unidades, escalas proporcionales, gridlines sutiles, tooltips y leyendas interactivas. **Listas:** uso de encabezados + listas semánticas (`<ul>`/`<ol>`), secciones colapsables y paginación/carga progresiva para grandes volúmenes. |
| **3. Progress tracking** | *Wizard, Helpbox, Progress Indicator* | **Wizards:** pasos numerados con propósito claro, permitir retroceder y editar, autoguardado o guardado explícito visible, errores inline, lógica condicional y pantalla de revisión previa al envío final. **Helpbox:** ayuda contextual estática o dinámica (`?`). **Progress Indicators:** distinguir claramente pasos completados, paso actual y pendientes; barra continua para procesos lineales, pasos clicables para no lineales y evitar spinners en bucle infinito en procesos largos sin feedback de avance. |
| **4. Navigation** | *Icons, Breadcrumbs, App Bar, Footer* | Enfoque **mobile-first** y simplicidad. **Íconos:** trazo y tamaño consistentes, incluir etiqueta textual cuando el ícono no sea universalmente inequívoco. **Breadcrumbs:** bajo la navegación global, etiquetas cortas (1–2 palabras) y separadores claros (`>`, `/`). **App Bar / Footer:** mantener navegación global persistente con indicador de sección activa y accesos secundarios en pie de página. |
| **5. Account management** | *Permission, Hiding Information, Granting Access* | **Permisos (RBAC):** principio de mínimo privilegio, granularidad, confirmación en cambios críticos de permisos y registro de auditoría (*audit trail*). **Ocultamiento:** visibilidad por rol, secciones colapsables, divulgación progresiva y toggle visible para mostrar/ocultar contraseñas. **Acceso:** terminología estándar (*Iniciar sesión*, *Registrarse*, *Solicitar acceso*), 2FA e indicador claro de sesión activa. |
| **6. Alert patterns** | *Error Messages, Popups, Modals, Snackbars* | **Errores:** explicar *qué falló, por qué y cómo resolverlo* inline sin culpar al usuario ni expulsarlo del flujo; usar resumen superior en formularios con múltiples errores y banner persistente para fallos globales. **Modales/Popups:** máximo 1 por pantalla, copy conciso, botón explícito de cierre (`X`/Esc) y solo cuando se requiere decisión obligatoria. **Snackbars/Toasts:** avisos temporales no intrusivos con opción *Undo* cuando corresponda. |

---

## 2. Jerarquía visual, Leyes de la Gestalt, Tipografía y Color

### Leyes de la Gestalt aplicadas a UI
- **Proximidad:** los elementos cercanos se perciben como grupo lógico (usar espaciado homogéneo y mayor separación entre bloques distintos que entre ítems de un mismo bloque).
- **Repetición / Semejanza:** estilos consistentes (color, tamaño, peso) unifican elementos con función equivalente y guían el escaneo visual.
- **Cierre, compleción, continuidad y conectividad:** permiten simplificar contenedores y reforzar relaciones sin saturar la interfaz con bordes innecesarios.

### Tipografía y escala jerárquica
- **3 niveles de jerarquía:** Primario (titulares que captan atención), Secundario (subtítulos que guían el escaneo) y Terciario (cuerpo de texto legible).
- **Rangos de referencia:**
  - Encabezados: máximo `60px` en Desktop/Tablet y `20px` en móvil.
  - Subtítulos: máximo `16px`.
  - Cuerpo de texto: entre `13px` y `16px` con interlineado y espaciado prudente (evitar texto microscópico `< 12px`).
- **Disciplina tipográfica:** máximo **2 familias tipográficas** (preferible 1 familia con múltiples pesos: Light, Regular, Medium, SemiBold, Bold); usar espacios negativos (*aires*) para descanso visual; reservar **MAYÚSCULAS** solo para etiquetas breves o CTAs cortos.

### Colorimetría y reglas WCAG de contraste
- **Regla 60–30–10:** 60 % color dominante (fondos/bloques), 30 % secundario (cabeceras/tarjetas) y 10 % acento (reservado exclusivamente para CTAs, enlaces y avisos clave).
- **Neutros:** preferir blanco roto/gris muy claro de fondo y gris muy oscuro para texto frente a blanco/negro puros para reducir fatiga visual.
- **Umbrales WCAG:**
  - Texto normal: **≥ 4.5:1** (AA) · **≥ 7:1** (AAA).
  - Texto grande: **≥ 3:1** (AA).
  - Enlaces sin subrayado ni otro indicador no cromático: **≥ 4.5:1** contra el fondo **y ≥ 3:1** contra el texto circundante.
- **Prohibiciones estrictas:**
  - Prohibido usar colores claros (amarillo, verde lima) como texto sobre fondo blanco.
  - Prohibido transmitir estado, error o interactividad **únicamente mediante el color** (combinar con subrayado, ícono, texto o peso).
  - Todo elemento crítico (texto, bordes, viñetas, controles) debe seguir siendo visible en modo de alto contraste.

---

## 3. Catálogo de Antipatrones Concretos a Detectar

### Formularios
- **Botón "Limpiar" / "Reset"** presente en formularios web (alto riesgo de pérdida accidental de datos; eliminar).
- **Datos sensibles innecesarios** sin justificación (ej. exigir documento de identidad/RUT en pasos donde no aplica, disparando abandono).
- **Campos sin `<label>`** que dependen únicamente de `placeholder` (desaparece al escribir y rompe accesibilidad).
- **Campos compuestos o selectores rígidos** (ej. teléfonos con prefijos desactualizados) en lugar de máscaras/validación flexible en front-end.
- **Diagramación en múltiples columnas** en formularios secuenciales que rompe el orden natural de lectura y tabulación.
- **Omitir requisitos de formato/validación** antes de enviar, sorprendiendo al usuario con errores post-submit.

### Botones, CTAs y Modales
- **Falta de jerarquía visual** entre el CTA primario y las acciones secundarias.
- **Controles interactivos con `<div>` o `<span>` + `onclick`** en lugar de `<button>` o `<a>` semántico (invisibles como controles para teclado, lectores de pantalla y agentes).
- **Falsos botones:** elementos no clicables (como logos o badges) estilizados como botones clicables.
- **Abuso de modales:** usar modales para mostrar errores/éxitos de formulario (deben ser inline o snackbar), modales a pantalla completa con scroll interno, o botones ambiguos en confirmaciones (ej. botón `"Cancelar"` dentro de un modal de *"¿Deseas cancelar tu pedido?"* — usar verbos explícitos como *"Sí, cancelar pedido"* / *"Mantener pedido"*).

### Mensajes de error
- Exponer **códigos técnicos internos** (ej. `ERR_500`, `Inc 3471 (F063)`) en lugar de explicación humana + acción de recuperación.
- **Culpar al usuario** en el tono o no ofrecer corrección inline junto al campo afectado.
- **Páginas 404 sin salida** hacia inicio, búsqueda o paso anterior.

### Navegación y densidad visual
- **No marcar la opción activa** en la navegación principal aunque existan breadcrumbs.
- **Estados visuales no expuestos en DOM/ARIA** (desplegables, acordeones o filtros sin `aria-expanded` / `aria-pressed` / `aria-current`).
- **Sobrecarga del color de acento** en títulos, íconos y bordes, diluyendo la prominencia de los CTAs reales.
- **Bloques de texto densos sin estructura** ni espaciado consistente que impiden el escaneo rápido.
