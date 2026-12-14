import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { UxCategory } from '../types/audit.js';

export interface UxSkillDefinition {
  id: string;
  name: string;
  shortLabel: string;
  plane: 'strategy' | 'scope' | 'structure' | 'skeleton' | 'surface' | 'cross';
  description: string;
  requiresTechnicalScan: boolean;
  relatedCategories: UxCategory[];
  knowledgeRefs: string[];
  body: string;
  filePath: string;
}

export interface TopicPreset {
  id: string;
  key: string;
  label: string;
  description: string;
  topicIds: string[];
}

const ORDERED_SKILL_IDS = [
  'estrategia-ux',
  'alcance-y-requerimientos',
  'arquitectura-de-la-informacion',
  'esqueleto-e-interaccion',
  'superficie-y-diseno-visual',
  'accesibilidad-digital',
  'usabilidad-y-evaluacion-heuristica',
  'ux-writing-y-microcopy',
  'validacion-y-pruebas-de-usabilidad',
  'visualizacion-datos-y-analitica',
  'diseno-pulido-y-anti-slop',
  'microinteracciones-y-motion-craft',
] as const;

export const TOPIC_PRESETS: TopicPreset[] = [
  {
    id: 'full',
    key: 'A',
    label: 'Auditoría Integral (todos los temas)',
    description: 'Evalúa las 12 dimensiones UX/UI desde estrategia hasta pulido anti-slop, motion y accesibilidad.',
    topicIds: [...ORDERED_SKILL_IDS],
  },
  {
    id: 'ui-a11y-mobile',
    key: 'B',
    label: 'Interfaz, Estados, Accesibilidad, Pulido y Móvil',
    description: 'Foco en código/app en vivo: estados UI, formularios, WCAG AA, web semántica, pulido anti-slop, motion y diseño responsive.',
    topicIds: [
      'esqueleto-e-interaccion',
      'superficie-y-diseno-visual',
      'accesibilidad-digital',
      'usabilidad-y-evaluacion-heuristica',
      'diseno-pulido-y-anti-slop',
      'microinteracciones-y-motion-craft',
    ],
  },
  {
    id: 'ia-flows-writing',
    key: 'C',
    label: 'Arquitectura de Información, Flujos y Microcopy',
    description: 'Foco en navegación, taxonomía, Card Sorting, claridad de textos, errores y recuperación.',
    topicIds: [
      'arquitectura-de-la-informacion',
      'esqueleto-e-interaccion',
      'ux-writing-y-microcopy',
      'usabilidad-y-evaluacion-heuristica',
    ],
  },
  {
    id: 'dashboard-data',
    key: 'D',
    label: 'Dashboard, Gráficos y Estrategia/Métricas',
    description: 'Foco en gráficos válidos, tablas enterprise, trazabilidad FOP, HEART y accesibilidad de datos.',
    topicIds: [
      'estrategia-ux',
      'visualizacion-datos-y-analitica',
      'esqueleto-e-interaccion',
      'accesibilidad-digital',
    ],
  },
  {
    id: 'discovery-mvp',
    key: 'E',
    label: 'Discovery, Estrategia, Alcance y Validación',
    description: 'Ideal para ideas, prototipos tempranos o redefinición de producto antes de programar.',
    topicIds: [
      'estrategia-ux',
      'alcance-y-requerimientos',
      'arquitectura-de-la-informacion',
      'validacion-y-pruebas-de-usabilidad',
    ],
  },
  {
    id: 'polish-motion',
    key: 'F',
    label: 'Pulido Visual, Anti-AI-Slop y Micro-interacciones',
    description: 'Foco pre-publicación: las 17 reglas de pulido, catálogo Anti-AI-Slop, 20 transiciones de alto oficio, 60 fps y accesibilidad.',
    topicIds: [
      'diseno-pulido-y-anti-slop',
      'microinteracciones-y-motion-craft',
      'superficie-y-diseno-visual',
      'accesibilidad-digital',
    ],
  },
];

let cachedSkills: UxSkillDefinition[] | null = null;

export function getPackageRoot(): string {
  const currentFile = fileURLToPath(import.meta.url);
  // src/skills/skillRegistry.ts or dist/skills/skillRegistry.js -> ../../
  return path.resolve(path.dirname(currentFile), '..', '..');
}

function parseFrontmatter(raw: string): {
  meta: Record<string, string | boolean | string[]>;
  body: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: raw.trim() };
  }

  const yamlBlock = match[1];
  const body = match[2].trim();
  const meta: Record<string, string | boolean | string[]> = {};
  let activeArrayKey: string | null = null;

  for (const rawLine of yamlBlock.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line.trim()) continue;

    const listMatch = line.match(/^\s*-\s+(.+)$/);
    if (listMatch && activeArrayKey) {
      const existing = meta[activeArrayKey];
      if (Array.isArray(existing)) {
        existing.push(listMatch[1].trim());
      }
      continue;
    }

    const kvMatch = line.match(/^([a-zA-Z0-9_]+):\s*(.*)$/);
    if (!kvMatch) continue;
    const key = kvMatch[1].trim();
    const val = kvMatch[2].trim();

    if (val === '') {
      meta[key] = [];
      activeArrayKey = key;
    } else if (val === 'true' || val === 'false') {
      meta[key] = val === 'true';
      activeArrayKey = null;
    } else {
      meta[key] = val.replace(/^["']|["']$/g, '');
      activeArrayKey = null;
    }
  }

  return { meta, body };
}

export async function loadAllSkills(forceReload = false): Promise<UxSkillDefinition[]> {
  if (cachedSkills && !forceReload) {
    return cachedSkills;
  }

  const root = getPackageRoot();
  const skillsDir = path.join(root, 'skills');
  const entries = await fs.readdir(skillsDir, { withFileTypes: true });
  const loaded: UxSkillDefinition[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillPath = path.join(skillsDir, entry.name, 'SKILL.md');
    try {
      const raw = await fs.readFile(skillPath, 'utf-8');
      const { meta, body } = parseFrontmatter(raw);
      if (meta.isOrchestrator === true || entry.name === 'ux-audit') {
        continue;
      }
      const id = String(meta.id || entry.name);
      loaded.push({
        id,
        name: String(meta.name || id),
        shortLabel: String(meta.shortLabel || meta.name || id),
        plane: (meta.plane as UxSkillDefinition['plane']) || 'cross',
        description: String(meta.description || ''),
        requiresTechnicalScan: Boolean(meta.requiresTechnicalScan),
        relatedCategories: Array.isArray(meta.relatedCategories)
          ? (meta.relatedCategories as UxCategory[])
          : [],
        knowledgeRefs: Array.isArray(meta.knowledgeRefs) ? (meta.knowledgeRefs as string[]) : [],
        body,
        filePath: skillPath,
      });
    } catch {
      // Skip folder without SKILL.md
    }
  }

  const orderIndex = new Map<string, number>(
    ORDERED_SKILL_IDS.map((id, idx) => [id, idx])
  );
  loaded.sort(
    (a, b) => (orderIndex.get(a.id) ?? 999) - (orderIndex.get(b.id) ?? 999)
  );

  cachedSkills = loaded;
  return loaded;
}

export async function getSkillsByIds(ids: string[]): Promise<UxSkillDefinition[]> {
  const all = await loadAllSkills();
  const set = new Set(ids);
  return all.filter((s) => set.has(s.id));
}

export async function loadKnowledgeContextForSkills(
  skills: UxSkillDefinition[],
  maxCharsPerDoc = 2600
): Promise<string> {
  const root = getPackageRoot();
  const uniqueRefs = Array.from(
    new Set(skills.flatMap((s) => s.knowledgeRefs))
  );

  const chunks: string[] = [];
  for (const relRef of uniqueRefs) {
    try {
      const fullPath = path.join(root, relRef);
      const content = await fs.readFile(fullPath, 'utf-8');
      const compact = content.slice(0, maxCharsPerDoc).trim();
      chunks.push(`### Referencia: ${relRef}\n${compact}`);
    } catch {
      // Ignore missing doc
    }
  }

  return chunks.join('\n\n');
}

export function suggestTopicsFromContext(params: {
  userGoal?: string;
  hasCodeOrUrl: boolean;
  briefText?: string;
}): { recommendedIds: string[]; reason: string } {
  const text = `${params.userGoal || ''} ${params.briefText || ''}`.toLowerCase();
  const selected = new Set<string>();

  if (/(dashboard|gr[aá]fico|chart|kpi|m[eé]trica|anal[ií]tica|bi\b|reporte|datos)/i.test(text)) {
    selected.add('visualizacion-datos-y-analitica');
    selected.add('estrategia-ux');
  }
  if (/(accesib(il|le)|wcag|a11y|sem[aá]ntic|aria|lector de pantalla|teclado|contraste)/i.test(text)) {
    selected.add('accesibilidad-digital');
  }
  if (/(navegaci|men[uú]|sitemap|card sort|arquitectura|buscar|buscador|taxonom)/i.test(text)) {
    selected.add('arquitectura-de-la-informacion');
  }
  if (/(copy|texto|microcopy|error|404|mensaje|tono|escritura|writing)/i.test(text)) {
    selected.add('ux-writing-y-microcopy');
  }
  if (/(m[oó]vil|mobile|responsive|visual|color|tipograf|estilo|ui\b|dise[nñ]o)/i.test(text)) {
    selected.add('superficie-y-diseno-visual');
  }
  if (/(formulario|form|checkout|flujo|estado|loading|error|empty|wireframe|interacci)/i.test(text)) {
    selected.add('esqueleto-e-interaccion');
  }
  if (/(heur[ií]stic|nielsen|usabilidad|fricci[oó]n|benchmark|competencia)/i.test(text)) {
    selected.add('usabilidad-y-evaluacion-heuristica');
  }
  if (/(test|prueba|validar|usuario|entrevista|guion|prototipo)/i.test(text)) {
    selected.add('validacion-y-pruebas-de-usabilidad');
  }
  if (/(estrateg|negocio|objetivo|brief|jtbd|journey|propuesta de valor)/i.test(text)) {
    selected.add('estrategia-ux');
  }
  if (/(mvp|alcance|requerimiento|moscow|historia|scope|prioriz)/i.test(text)) {
    selected.add('alcance-y-requerimientos');
  }
  if (/(polish|pulid[oa]|anti-?slop|slop|vibe-?coded|hallmark|gradiente|svh|sombra|meta tag|og:image|acabado|craft)/i.test(text)) {
    selected.add('diseno-pulido-y-anti-slop');
  }
  if (/(motion|animaci[oó]n|transici[oó]n|micro-?interacci|shimmer|skeleton|confetti|tilt|spring|fps|reduced-motion|toast|hover)/i.test(text)) {
    selected.add('microinteracciones-y-motion-craft');
  }

  if (selected.size > 0) {
    // Ensure usability heuristics is paired when evaluating live/code UI
    if (params.hasCodeOrUrl && selected.size < 3) {
      selected.add('usabilidad-y-evaluacion-heuristica');
    }
    return {
      recommendedIds: Array.from(selected),
      reason: 'Temas seleccionados automáticamente según tus objetivos y el contexto del Brief.',
    };
  }

  if (params.hasCodeOrUrl) {
    return {
      recommendedIds: [
        'esqueleto-e-interaccion',
        'arquitectura-de-la-informacion',
        'accesibilidad-digital',
        'usabilidad-y-evaluacion-heuristica',
        'ux-writing-y-microcopy',
      ],
      reason: 'Selección equilibrada para auditar una interfaz con código/URL (estados, AI, accesibilidad, heurísticas y copy).',
    };
  }

  return {
    recommendedIds: [
      'estrategia-ux',
      'alcance-y-requerimientos',
      'arquitectura-de-la-informacion',
      'validacion-y-pruebas-de-usabilidad',
    ],
    reason: 'Selección enfocada en descubrimiento y definición de producto (sin código ni URL todavía).',
  };
}

export function resolveTopicSelectionInput(
  input: string,
  allSkills: UxSkillDefinition[],
  recommendedIds: string[]
): string[] {
  const clean = input.trim();
  if (!clean) return recommendedIds;

  const upper = clean.toUpperCase();
  if (upper === 'R' || upper === 'RECOMENDADO' || upper === 'SUGERIDO') {
    return recommendedIds;
  }

  const preset = TOPIC_PRESETS.find(
    (p) => p.key.toUpperCase() === upper || p.id.toLowerCase() === clean.toLowerCase()
  );
  if (preset) {
    return preset.topicIds;
  }

  const tokens = clean
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const chosen = new Set<string>();
  for (const token of tokens) {
    const num = Number(token);
    if (!Number.isNaN(num) && num >= 1 && num <= allSkills.length) {
      chosen.add(allSkills[num - 1].id);
      continue;
    }
    const matched = allSkills.find(
      (s) =>
        s.id.toLowerCase() === token.toLowerCase() ||
        s.id.toLowerCase().includes(token.toLowerCase()) ||
        s.shortLabel.toLowerCase().includes(token.toLowerCase())
    );
    if (matched) {
      chosen.add(matched.id);
    }
  }

  return chosen.size > 0 ? Array.from(chosen) : recommendedIds;
}

export function mapFindingToTopicId(category: UxCategory, findingId = ''): string {
  const idUpper = findingId.toUpperCase();
  if (idUpper.startsWith('POLISH-') || idUpper.startsWith('ANTISLOP-') || idUpper.startsWith('DECISION-DESIGN-POLISH')) {
    return 'diseno-pulido-y-anti-slop';
  }
  if (idUpper.startsWith('MOTION-') || idUpper.startsWith('DECISION-MOTION-CRAFT')) {
    return 'microinteracciones-y-motion-craft';
  }
  if (idUpper.startsWith('VIZ-') || idUpper.startsWith('LIVE-CHART')) {
    return 'visualizacion-datos-y-analitica';
  }
  if (idUpper.startsWith('MOBILE-') || idUpper.startsWith('LIVE-MOBILE') || idUpper.startsWith('LIVE-TOUCH')) {
    return 'superficie-y-diseno-visual';
  }
  if (idUpper.startsWith('ERR-CRYPTIC') || idUpper.startsWith('TAX-COPY') || idUpper.startsWith('TAX-CTA')) {
    return 'ux-writing-y-microcopy';
  }

  switch (category) {
    case 'loading_state':
    case 'error_state':
    case 'empty_state':
    case 'success_feedback':
    case 'form_validation':
      return 'esqueleto-e-interaccion';
    case 'navigation':
    case 'card_sorting':
      return 'arquitectura-de-la-informacion';
    case 'taxonomy':
    case 'ux_writing':
      return 'ux-writing-y-microcopy';
    case 'accessibility':
    case 'semantic_web':
      return 'accesibilidad-digital';
    case 'visual_design':
    case 'mobile_responsive':
      return 'superficie-y-diseno-visual';
    case 'design_polish':
      return 'diseno-pulido-y-anti-slop';
    case 'motion_craft':
      return 'microinteracciones-y-motion-craft';
    case 'data_visualization':
      return 'visualizacion-datos-y-analitica';
    case 'strategy_metrics':
      return 'estrategia-ux';
    case 'heuristics':
    default:
      return 'usabilidad-y-evaluacion-heuristica';
  }
}
