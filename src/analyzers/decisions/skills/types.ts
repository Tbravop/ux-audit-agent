import type {
  DesignDecisionSkillId,
  DesignDecisionVerdict,
  UxFinding,
  ViewDesignTelemetry,
} from '../../../types/audit.js';
import type { DesignDecisionOverrides } from '../../components/componentContracts.js';

export interface DecisionSkillContext {
  telemetry: ViewDesignTelemetry;
  overrides: DesignDecisionOverrides;
  slug: string;
}

export interface DecisionSkillResult {
  verdicts: DesignDecisionVerdict[];
  findings: UxFinding[];
}

export interface DeterministicDecisionSkill {
  id: DesignDecisionSkillId;
  name: string;
  referenceDoc: string;
  evaluate: (ctx: DecisionSkillContext) => DecisionSkillResult;
}

export function slugifyViewId(viewId: string): string {
  return viewId.replace(/[^a-z0-9]/gi, '_').replace(/^_+|_+$/g, '') || 'root';
}
