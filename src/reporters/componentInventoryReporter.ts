import type { ProjectDesignSystemInventory, UxAuditReport } from '../types/audit.js';

function statusBadge(status: ProjectDesignSystemInventory['componentizationStatus']): string {
  switch (status) {
    case 'none':
      return 'Sin arquitectura de componentes reutilizables';
    case 'partial':
      return 'Componentización parcial (existen patrones repetidos sin encapsular)';
    case 'mature':
      return 'Arquitectura componentizada detectada';
  }
}

export function renderComponentInventoryReport(report: UxAuditReport): string {
  const ds = report.projectDesignSystem;
  const lines: string[] = [];

  lines.push('# Inventario de Componentes y Observación de Consistencia (Design System)');
  lines.push('');
  lines.push(`- **Fecha:** ${report.metadata.generatedAt}`);
  if (report.metadata.sourceDir) {
    lines.push(`- **Código analizado:** \`${report.metadata.sourceDir}\` (${report.metadata.filesScanned} archivo(s))`);
  }
  if (report.metadata.targetUrl) {
    lines.push(`- **URL inspeccionada:** ${report.metadata.targetUrl}`);
  }

  if (!ds) {
    lines.push('');
    lines.push(
      '> No se ejecutó el análisis de inventario de componentes para esta sesión (no se proporcionó código fuente ni vistas capturadas).'
    );
    return lines.join('\n');
  }

  lines.push(`- **Estado de componentización:** **${statusBadge(ds.componentizationStatus)}**`);
  lines.push('');

  // Section 1: Main observation on consistency & states
  lines.push('## Observación sobre Consistencia y Estados de Interfaz');
  lines.push('');
  lines.push(`> ${ds.consistencyObservation}`);
  lines.push('');

  if (ds.componentizationStatus !== 'mature') {
    lines.push('### Por qué la ausencia de componentes reutilizables dificulta mantener consistencia');
    lines.push('');
    lines.push(
      '- **Consistencia entre vistas:** Cuando los botones, menús, formularios, modales o tablas se escriben de forma aislada en cada pantalla, cualquier cambio de estilo, accesibilidad o comportamiento obliga a editar múltiples archivos manualmente.'
    );
    lines.push(
      '- **Consistencia entre instancias de un mismo componente:** Un mismo elemento (por ejemplo, un botón primario, un selector o un diálogo) termina teniendo variantes distintas de tamaño, espaciado, foco o interacción en distintas partes de la aplicación.'
    );
    lines.push(
      '- **Consistencia en todos sus estados:** Los estados que no se ven a primera vista (`hover`, `active`, `focus-visible`, `disabled`, `loading`, `error`, `empty`, `aria-expanded`, `aria-invalid`) son los primeros en olvidarse o quedar distintos entre una vista y otra cuando no están encapsulados en una sola definición reutilizable.'
    );
    lines.push('');
  }

  // Section 2: Design System files & UI libraries detected
  lines.push('## Documentación de Design System y Librerías UI Detectadas');
  lines.push('');
  lines.push(
    `- **\`DESIGN.md\`:** ${ds.hasDesignMd ? `Detectado (\`${ds.designMdPath || 'DESIGN.md'}\`) — usado como referencia de diseño en la auditoría.` : 'No encontrado en la raíz del proyecto.'}`
  );
  lines.push(
    `- **\`COMPONENTS.md\`:** ${ds.hasComponentsMd ? `Detectado (\`${ds.componentsMdPath || 'COMPONENTS.md'}\`) — usado como referencia de componentes en la auditoría.` : 'No encontrado en la raíz del proyecto.'}`
  );
  lines.push(
    `- **Reglas personalizadas (\`.ux-audit/components.json\`):** ${ds.hasCustomOverridesFile ? 'Detectado — umbrales y reglas del proyecto aplicados.' : 'No configurado (se aplicaron los estándares WAI-ARIA APG / WCAG 2.2 por defecto).'}`
  );
  lines.push(
    `- **Librerías de componentes UI en \`package.json\`:** ${
      ds.uiLibrariesDetected.length > 0
        ? ds.uiLibrariesDetected.map((lib) => `\`${lib}\``).join(', ')
        : 'Ninguna detectada'
    }`
  );
  lines.push('');

  // Section 3: Reusable components found
  lines.push('## Componentes Reutilizables Encontrados en el Proyecto');
  lines.push('');
  if (ds.reusableComponentsFound.length === 0) {
    lines.push(
      'No se encontraron archivos de componentes UI reutilizables en carpetas dedicadas (como `src/components/`, `components/`, `src/ui/` o `shared/`). Toda la interfaz detectada está construida directamente dentro de las vistas.'
    );
  } else {
    lines.push(
      `Se identificaron **${ds.reusableComponentsFound.length}** archivo(s) de componentes reutilizables en el repositorio:`
    );
    lines.push('');
    for (const comp of ds.reusableComponentsFound) {
      lines.push(`- **${comp.name}** — \`${comp.relativePath}\``);
    }
  }
  lines.push('');

  // Section 4: Patterns that exist in views but are NOT components (bulleted list, NOT a table)
  lines.push('## Patrones que Existen en las Vistas pero NO son Componentes Reutilizables');
  lines.push('');
  if (ds.nonComponentizedPatterns.length === 0) {
    lines.push(
      'No se detectaron patrones UI sin encapsular fuera de los componentes reutilizables del proyecto.'
    );
  } else {
    lines.push(
      `Se detectaron **${ds.nonComponentizedPatterns.length}** tipos de patrones de interfaz presentes en las vistas que hoy no cuentan con un componente reutilizable propio:`
    );
    lines.push('');
    for (const pattern of ds.nonComponentizedPatterns) {
      lines.push(`### ${pattern.displayName} (\`${pattern.componentType}\`)`);
      lines.push(`- **Apariciones detectadas:** ${pattern.occurrences}`);
      if (pattern.files.length > 0) {
        lines.push(
          `- **Dónde aparece hoy:** ${pattern.files.map((f) => `\`${f}\``).join(', ')}`
        );
      }
      lines.push(`- **Por qué no es un componente:** ${pattern.reason}`);
      if (pattern.statesAtRisk.length > 0) {
        lines.push(
          `- **Estados con riesgo de perder consistencia entre vistas:** ${pattern.statesAtRisk
            .map((s) => `\`${s}\``)
            .join(', ')}`
        );
      }
      lines.push('');
    }
  }

  // Section 5: Actionable next steps
  lines.push('## Próximos Pasos Recomendados');
  lines.push('');
  if (ds.nonComponentizedPatterns.length > 0) {
    const topPatterns = ds.nonComponentizedPatterns
      .slice(0, 4)
      .map((p) => p.displayName)
      .join(', ');
    lines.push(
      `- **Extraer primero los patrones más repetidos:** Comienza creando componentes reutilizables para **${topPatterns}**, definiendo en un solo lugar sus variantes visuales, semántica HTML/ARIA y todos sus estados (\`default\`, \`hover\`, \`focus-visible\`, \`disabled\`, \`loading\`, \`error\`).`
    );
  }
  if (!ds.hasDesignMd && !ds.hasComponentsMd) {
    lines.push(
      '- **Documentar reglas del sistema de diseño:** Crea un archivo `DESIGN.md` o `COMPONENTS.md` en la raíz del proyecto con tokens (colores, tipografía, espaciado) y reglas por componente; `ux-audit` lo leerá automáticamente en futuras auditorías.'
    );
  }
  if (!ds.hasCustomOverridesFile) {
    lines.push(
      '- **Personalizar umbrales de auditoría (opcional):** Si tu sistema de diseño tiene reglas específicas (por ejemplo, máximo de ítems en el menú o tamaño mínimo táctil), puedes crear `.ux-audit/components.json` para que el auditor las respete.'
    );
  }

  return lines.join('\n');
}
