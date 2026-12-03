import {
  mapFindingToTopicId,
  type UxSkillDefinition,
} from '../skills/skillRegistry.js';
import {
  severityToNielsen,
  type AuditDepth,
  type NavigationAnalysis,
  type ScoreBand,
  type Severity,
  type TaxonomyAnalysis,
  type TopicScore,
  type UxBrief,
  type UxFinding,
  type UxScores,
  type ViewStateCoverage,
} from '../types/audit.js';

export interface AiTopicEvaluation {
  topicId: string;
  score: number;
  rationale: string;
}

const NIELSEN_PENALTY_WEIGHTS: Record<Severity, number> = {
  critical: 2.6,
  high: 1.4,
  medium: 0.7,
  low: 0.25,
};

export function scoreToBand(score: number): ScoreBand {
  if (score >= 9.5) return 'referente';
  if (score >= 8.0) return 'solido';
  if (score >= 6.0) return 'aprobado';
  if (score >= 4.0) return 'insuficiente';
  return 'critico';
}

export function bandDisplayLabel(band: ScoreBand): string {
  switch (band) {
    case 'referente':
      return '🌟 Referente (9.5–10)';
    case 'solido':
      return '🟢 Sólido (8.0–9.4)';
    case 'aprobado':
      return '🟡 Aprobado con fricciones (6.0–7.9)';
    case 'insuficiente':
      return '🟠 Insuficiente (4.0–5.9)';
    case 'critico':
      return '🔴 Crítico / No logrado (0.0–3.9)';
  }
}

export function roundScore10(value: number): number {
  const clamped = Math.max(0, Math.min(10, value));
  return Math.round(clamped * 10) / 10;
}

export function enrichFindingMetadata(finding: UxFinding): UxFinding {
  return {
    ...finding,
    nielsenSeverity: finding.nielsenSeverity ?? severityToNielsen(finding.severity),
    topicId: finding.topicId ?? mapFindingToTopicId(finding.category, finding.id),
  };
}

function findingBelongsToTopic(finding: UxFinding, skill: UxSkillDefinition): boolean {
  const mapped = finding.topicId ?? mapFindingToTopicId(finding.category, finding.id);
  if (mapped === skill.id) return true;
  if (skill.id === 'usabilidad-y-evaluacion-heuristica') {
    return (
      finding.category === 'heuristics' ||
      Boolean(finding.heuristicId) ||
      Boolean(finding.frameworkReference && /nielsen|pierotti|shneiderman|heur/i.test(finding.frameworkReference))
    );
  }
  return skill.relatedCategories.includes(finding.category);
}

function deterministicQualitativeBaseline(
  skill: UxSkillDefinition,
  brief?: UxBrief
): { score: number; rationale: string } {
  if (!brief || brief.mode === 'none') {
    return {
      score: 6.5,
      rationale:
        'Evaluación base sin Brief completo ni sesión IA: se recomienda completar objetivos, público y criterios de éxito para calificar con precisión estratégica.',
    };
  }

  let score = 6.0;
  const notes: string[] = [];

  if (skill.id === 'estrategia-ux') {
    if (brief.objectives) score += 1.2;
    if (brief.currentProblems) score += 0.8;
    if (brief.successMetrics) score += 1.0;
    else notes.push('faltan métricas de éxito/KPIs verificables');
    if (brief.targetAudience) score += 0.7;
    if (brief.references) score += 0.3;
  } else if (skill.id === 'alcance-y-requerimientos') {
    if (brief.userActionsVerbs) score += 1.5;
    else notes.push('faltan acciones clave del usuario expresadas en verbos');
    if (brief.hasExistingContent) score += 0.8;
    if (brief.hasMaintenanceTeam) score += 0.7;
    if (brief.languages) score += 0.5;
    if (brief.objectives) score += 0.5;
  } else if (skill.id === 'validacion-y-pruebas-de-usabilidad') {
    if (brief.successMetrics) score += 1.2;
    else notes.push('definir métricas de éxito antes de probar');
    if (brief.targetAudience) score += 1.0;
    if (brief.userActionsVerbs) score += 0.8;
    notes.push('requiere validación empírica con 5–10 usuarios reales');
  } else {
    if (brief.objectives) score += 0.8;
    if (brief.targetAudience) score += 0.7;
  }

  const finalScore = roundScore10(Math.min(9.2, score));
  const rationale =
    notes.length > 0
      ? `Evaluación contextual basada en Brief (${brief.mode}): brechas detectadas — ${notes.join('; ')}.`
      : `Contexto sólido en el Brief (${brief.mode}) alineado a los criterios de ${skill.shortLabel}.`;

  return { score: finalScore, rationale };
}

export function computeTopicScoresOutOf10(params: {
  selectedSkills: UxSkillDefinition[];
  topicDepths?: Record<string, AuditDepth>;
  defaultDepth?: AuditDepth;
  findings: UxFinding[];
  stateCoverage: ViewStateCoverage[];
  navigation: NavigationAnalysis;
  taxonomy: TaxonomyAnalysis;
  viewsCount: number;
  hasTechnicalEvidence: boolean;
  brief?: UxBrief;
  aiTopicEvaluations?: AiTopicEvaluation[];
}): UxScores {
  const {
    selectedSkills,
    topicDepths = {},
    defaultDepth = 'deep',
    findings,
    stateCoverage,
    navigation,
    taxonomy,
    viewsCount,
    hasTechnicalEvidence,
    brief,
    aiTopicEvaluations = [],
  } = params;

  const aiEvalMap = new Map(
    aiTopicEvaluations.map((e) => [e.topicId, e])
  );
  const scaleFactor = Math.sqrt(Math.max(1, viewsCount));
  const topicScores: TopicScore[] = [];

  for (const skill of selectedSkills) {
    const depth: AuditDepth = topicDepths[skill.id] ?? defaultDepth;
    const matched = findings.filter((f) => findingBelongsToTopic(f, skill));
    const criticalCount = matched.filter((f) => f.severity === 'critical').length;
    const highCount = matched.filter((f) => f.severity === 'high').length;
    const mediumCount = matched.filter((f) => f.severity === 'medium').length;
    const lowCount = matched.filter((f) => f.severity === 'low').length;

    const aiEval = aiEvalMap.get(skill.id);
    let score: number;
    let rationale: string;

    if (!skill.requiresTechnicalScan && matched.length === 0) {
      if (aiEval) {
        score = roundScore10(aiEval.score);
        rationale = aiEval.rationale;
      } else {
        const baseline = deterministicQualitativeBaseline(skill, brief);
        score = baseline.score;
        rationale = baseline.rationale;
      }
    } else if (!hasTechnicalEvidence && matched.length === 0) {
      if (aiEval) {
        score = roundScore10(aiEval.score);
        rationale = aiEval.rationale;
      } else {
        const baseline = deterministicQualitativeBaseline(skill, brief);
        score = baseline.score;
        rationale = `${baseline.rationale} (Sin escaneo de código/URL en esta sesión).`;
      }
    } else {
      let rawPenalty = 0;
      for (const f of matched) {
        rawPenalty += NIELSEN_PENALTY_WEIGHTS[f.severity];
      }

      // Deterministic structural coverage penalties calibrated to 0-10
      if (skill.id === 'esqueleto-e-interaccion') {
        const missingCriticalStates = stateCoverage.filter(
          (c) => c.loadingState === 'missing' || c.errorState === 'missing'
        ).length;
        rawPenalty += missingCriticalStates * 0.45;
      } else if (skill.id === 'arquitectura-de-la-informacion') {
        if (navigation.orphanPages.length > 0) rawPenalty += 0.8;
        if (navigation.deadEndPages.length > 0) rawPenalty += 0.7;
      } else if (skill.id === 'ux-writing-y-microcopy') {
        if (taxonomy.ambiguousLabels.length > 3) rawPenalty += 0.6;
      }

      const normalizedPenalty = rawPenalty / scaleFactor;
      let detScore = roundScore10(10 * Math.exp(-0.22 * normalizedPenalty));

      // Safety caps based on Nielsen 4 (critical blockers)
      if (criticalCount >= 2) {
        detScore = Math.min(detScore, 4.9);
      } else if (criticalCount === 1) {
        detScore = Math.min(detScore, 6.5);
      }

      if (aiEval) {
        // Blend deterministic evidence (65%) with AI qualitative skill evaluation (35%), preserving critical caps
        let blended = roundScore10(detScore * 0.65 + roundScore10(aiEval.score) * 0.35);
        if (criticalCount >= 2) blended = Math.min(blended, 4.9);
        else if (criticalCount === 1) blended = Math.min(blended, 6.5);
        score = blended;
        rationale = aiEval.rationale;
      } else {
        score = detScore;
        if (matched.length === 0) {
          rationale = `Sin hallazgos deterministas en ${skill.shortLabel} sobre ${Math.max(1, viewsCount)} vista(s) analizada(s).`;
        } else {
          rationale = `${matched.length} hallazgo(s) detectado(s): ${criticalCount} críticos (N4), ${highCount} altos (N3), ${mediumCount} medios (N2), ${lowCount} bajos (N1).`;
        }
      }
    }

    topicScores.push({
      topicId: skill.id,
      topicName: skill.name,
      depth,
      score,
      maxScore: 10,
      band: scoreToBand(score),
      findingsCount: matched.length,
      criticalCount,
      highCount,
      rationale,
    });
  }

  const overall =
    topicScores.length > 0
      ? roundScore10(
          topicScores.reduce((acc, item) => acc + item.score, 0) / topicScores.length
        )
      : 0;

  return {
    scale: 10,
    overall,
    band: scoreToBand(overall),
    selectedTopics: selectedSkills.map((s) => s.id),
    topicScores,
  };
}
