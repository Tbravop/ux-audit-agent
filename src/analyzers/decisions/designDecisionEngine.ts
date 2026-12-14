import type {
  DesignDecisionVerdict,
  LiveViewCapture,
  NavigationAnalysis,
  StaticFileAnalysis,
  UxFinding,
  ViewDesignTelemetry,
} from '../../types/audit.js';
import type { ProjectComponentOverrides } from '../components/componentContracts.js';
import { mergeDesignTelemetry } from './designTelemetry.js';
import { controlProportionSkill } from './skills/controlProportionSkill.js';
import { dashboardDensitySkill } from './skills/dashboardDensitySkill.js';
import { designPolishSkill } from './skills/designPolishSkill.js';
import { filterPlacementSkill } from './skills/filterPlacementSkill.js';
import { modalVsDrawerSkill } from './skills/modalVsDrawerSkill.js';
import { motionCraftSkill } from './skills/motionCraftSkill.js';
import { navigationLayoutSkill } from './skills/navigationLayoutSkill.js';
import { peerAlignmentSkill } from './skills/peerAlignmentSkill.js';
import { progressiveFormSkill } from './skills/progressiveFormSkill.js';
import { truncationGuardSkill } from './skills/truncationGuardSkill.js';
import { slugifyViewId, type DeterministicDecisionSkill } from './skills/types.js';
import {
  evaluateCrossViewVariantConsistency,
  variantConsistencySkill,
} from './skills/variantConsistencySkill.js';
import { evaluateProjectViewConnectivity } from './skills/viewConnectivitySkill.js';
import { wizardProgressSkill } from './skills/wizardProgressSkill.js';

export const DETERMINISTIC_DECISION_SKILLS: DeterministicDecisionSkill[] = [
  filterPlacementSkill,
  wizardProgressSkill,
  progressiveFormSkill,
  modalVsDrawerSkill,
  dashboardDensitySkill,
  navigationLayoutSkill,
  controlProportionSkill,
  peerAlignmentSkill,
  truncationGuardSkill,
  variantConsistencySkill,
  designPolishSkill,
  motionCraftSkill,
];

export interface DesignDecisionEvaluationResult {
  telemetryByView: ViewDesignTelemetry[];
  verdicts: DesignDecisionVerdict[];
  findings: UxFinding[];
}

function normalizeViewKey(viewId: string): string {
  const cleaned = viewId.trim().toLowerCase().replace(/\/+$/, '');
  return cleaned || '/';
}

export function evaluateDesignDecisions(params: {
  staticFiles: StaticFileAnalysis[];
  liveCaptures: LiveViewCapture[];
  navigation?: NavigationAnalysis;
  overrides?: ProjectComponentOverrides;
}): DesignDecisionEvaluationResult {
  const { staticFiles, liveCaptures, navigation, overrides } = params;
  const decisionOverrides = overrides?.designDecisions || {};

  // Index static telemetry by normalized viewId (only real views, not helper components/CSS)
  const staticByKey = new Map<string, ViewDesignTelemetry>();
  for (const sf of staticFiles) {
    if (sf.fileType === 'css' || sf.isView === false || !sf.designTelemetry) continue;
    const key = normalizeViewKey(sf.viewId);
    const existing = staticByKey.get(key);
    staticByKey.set(key, existing ? mergeDesignTelemetry(existing, sf.designTelemetry)! : sf.designTelemetry);
  }

  // Merge live telemetry with matching static telemetry
  const mergedByKey = new Map<string, ViewDesignTelemetry>(staticByKey);
  for (const cap of liveCaptures) {
    if (!cap.designTelemetry) continue;
    const key = normalizeViewKey(cap.routePath);
    const existing = mergedByKey.get(key);
    mergedByKey.set(key, existing ? mergeDesignTelemetry(existing, cap.designTelemetry)! : cap.designTelemetry);
  }

  const telemetryByView = Array.from(mergedByKey.values());
  const verdicts: DesignDecisionVerdict[] = [];
  const findings: UxFinding[] = [];
  const seenFindingIds = new Set<string>();

  for (const telemetry of telemetryByView) {
    const slug = slugifyViewId(telemetry.viewId);
    for (const skill of DETERMINISTIC_DECISION_SKILLS) {
      const res = skill.evaluate({
        telemetry,
        overrides: decisionOverrides,
        slug,
      });
      verdicts.push(...res.verdicts);
      for (const f of res.findings) {
        if (!seenFindingIds.has(f.id)) {
          seenFindingIds.add(f.id);
          findings.push(f);
        }
      }
    }
  }

  // Cross-view consistency evaluation (exact identity + family coherence across all views/tabs)
  const crossViewRes = evaluateCrossViewVariantConsistency(telemetryByView);
  verdicts.push(...crossViewRes.verdicts);
  for (const f of crossViewRes.findings) {
    if (!seenFindingIds.has(f.id)) {
      seenFindingIds.add(f.id);
      findings.push(f);
    }
  }

  // Project-wide bidirectional inter-view connectivity verification
  const connectivityRes = evaluateProjectViewConnectivity({
    navigation,
    staticFiles,
    liveCaptures,
  });
  verdicts.push(...connectivityRes.verdicts);
  for (const f of connectivityRes.findings) {
    if (!seenFindingIds.has(f.id)) {
      seenFindingIds.add(f.id);
      findings.push(f);
    }
  }

  return {
    telemetryByView,
    verdicts,
    findings,
  };
}

export function formatDesignDecisionsForPrompt(
  verdicts: DesignDecisionVerdict[],
  telemetryByView: ViewDesignTelemetry[]
): string {
  if (telemetryByView.length === 0) return '';

  const lines: string[] = [
    '## Juicio de Diseño y Árboles de Decisión (13 Skills Deterministas)',
    'Aplica el marco **Arquetipo → Señales medidas → Tradeoff → Decisión recomendada** al razonar sobre layouts, filtros, formularios largos, procedimientos multi-paso, conectividad entre vistas, pulido anti-slop y motion craft (inspeccionando también las capturas):',
    '- Filtros: 1–5 filtros compactos en dashboard/tabla ancha -> Barra Superior; >= 6 facetas sin nav lateral -> Left Faceted Sidebar; >= 6 facetas CON nav lateral -> Drawer colapsable ("Filtros (N)").',
    '- Flujos multi-paso / creación: siempre exigir indicador "Paso X de Y" (Stepper), botón "Anterior" sin perder datos y revisión final.',
    '- Formularios: 1–5 campos -> 1 vista/1 columna; 6–10 -> <fieldset> Chunking; 11–17 -> dividir en 3–4 pasos o acordeón; >= 18 -> Wizard obligatorio (3–5 pasos) + borrador. Si propones dividir un formulario largo, sugiere los nombres concretos de los pasos según los campos reales.',
    '- Modal vs. Drawer vs. Página: > 5 campos o scroll interno en modal -> migrar a Side Drawer (6–10 campos) o Página dedicada (>= 11 campos).',
    '- Dashboard: evitar doble sidebar (< 62% ancho útil) y sobrecarga de > 6 KPIs sin jerarquía.',
    '- Proporción, espaciado interno, alineación, truncamiento y variaciones: dar respiro simétrico (>= 12px) a íconos/chevrons y gap de 8px entre label+icon; alinear controles hermanos del mismo propósito y KPIs; evitar textos truncados con "..." sin tooltip/wrap adecuado; exigir identidad exacta en componentes repetidos y coherencia de familia entre todas las vistas.',
    '- Conectividad entre vistas: todas las rutas y vistas del proyecto deben poder viajar entre sí y volver al inicio (sin páginas huérfanas, callejones sin salida ni trampas unidireccionales).',
    '- Pulido Visual y Anti-AI-Slop (17 reglas + Floor/Reflex/Finish): consolidar ejes de alineación, botones en 1 línea, grises del mismo matiz, pesos ≥ 400 en texto < 18px, highlights activos sin desplazamiento lateral, sombras tintadas sobre color, opacidad grupal, `100svh`, comillas colgantes y cero clichés IA.',
    '- Higiene Motion y Micro-interacciones (20 transiciones + 8 estados): 60 fps solo en `transform`/`opacity` (cero `transition: all`), `@media (prefers-reduced-motion: reduce)`, focus ring instantáneo, salidas 60–75 % más rápidas que entradas y *Silent Success*.',
  ];

  if (verdicts.length > 0) {
    lines.push('', 'Veredictos deterministas ya disparados:');
    for (const v of verdicts.slice(0, 10)) {
      lines.push(
        `- [${v.skillId} · ${v.viewId} (${v.archetype})] Actual: ${v.currentPattern} → Recomendado: ${v.recommendedPattern}. Señales: ${v.measuredSignals.join('; ')}.`
      );
    }
  }

  return lines.join('\n');
}
