import type { UxFinding, UxWaiverEntry } from '../../types/audit.js';
import type { ScannedFile } from './fileScanner.js';

const COMMENT_MARKER_RE =
  /(?:\/\/|\/\*|<!--|\{\/\*)\s*(ux-waiver|shortcut)\s*:\s*(.+?)(?:\*\/|-->|\*\/\})?$/i;

const TRIGGER_SPLIT_RE =
  /(?:,\s*(?:trigger|cuando|when|revisar|upgrade|until|hasta)\s*[:=]?\s*|\s+—\s*(?:trigger|cuando|when|revisar|upgrade)\s*[:=]?\s*)/i;

export function scanUxWaivers(files: ScannedFile[]): UxWaiverEntry[] {
  const entries: UxWaiverEntry[] = [];

  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(COMMENT_MARKER_RE);
      if (!match) continue;

      const marker = match[1].toLowerCase() as 'ux-waiver' | 'shortcut';
      const rawBody = match[2].replace(/(\*\/|-->|\*\/\})\s*$/, '').trim();
      if (!rawBody) continue;

      // Ignore accidental prose mentions of "keyboard shortcut:"
      if (marker === 'shortcut' && /keyboard|teclado|ctrl\+|cmd\+/i.test(lines[i])) {
        continue;
      }

      let ruleOrScope = 'general';
      let reason = rawBody;
      let upgradeTrigger: string | undefined;

      if (marker === 'ux-waiver') {
        // Expected formats:
        //   // ux-waiver: POLISH-VIEWPORT-DVH-VH — hero dinámico intencional, trigger: migrar a svh en Q3
        //   // ux-waiver: modal-6-campos — decisión producto, revisar cuando haya >20% tráfico móvil
        const ruleSplit = rawBody.match(/^([A-Za-z0-9_.-]+)\s*(?:—|--|-|:)\s*(.+)$/);
        if (ruleSplit) {
          ruleOrScope = ruleSplit[1].trim();
          reason = ruleSplit[2].trim();
        }
        const trigMatch = reason.match(TRIGGER_SPLIT_RE);
        if (trigMatch && trigMatch.index !== undefined) {
          const left = reason.slice(0, trigMatch.index).trim();
          const right = reason.slice(trigMatch.index + trigMatch[0].length).trim();
          if (right) {
            reason = left;
            upgradeTrigger = right;
          }
        }
      } else {
        // Ponytail convention: shortcut: <limit/ceiling>, <when to upgrade>
        const parts = rawBody.split(/,\s+/);
        if (parts.length >= 2) {
          ruleOrScope = 'shortcut';
          reason = parts[0].trim();
          upgradeTrigger = parts.slice(1).join(', ').trim();
        } else {
          ruleOrScope = 'shortcut';
          reason = rawBody;
        }
      }

      entries.push({
        file: file.relativePath,
        line: i + 1,
        marker,
        ruleOrScope,
        reason,
        upgradeTrigger: upgradeTrigger || undefined,
        hasNoTrigger: !upgradeTrigger,
      });
    }
  }

  return entries;
}

export interface WaiverFilterResult {
  activeFindings: UxFinding[];
  waivedFindings: Array<{ finding: UxFinding; waiver: UxWaiverEntry }>;
}

/**
 * Applies documented `ux-waiver:` entries strictly to non-blocking `reflex` / `finish` findings.
 * Floor gates and `critical` (Nielsen 4) blockers are NEVER waivable.
 */
export function applyReflexWaivers(
  findings: UxFinding[],
  waivers: UxWaiverEntry[]
): WaiverFilterResult {
  if (waivers.length === 0) {
    return { activeFindings: findings, waivedFindings: [] };
  }

  const activeFindings: UxFinding[] = [];
  const waivedFindings: Array<{ finding: UxFinding; waiver: UxWaiverEntry }> = [];

  for (const finding of findings) {
    // Hard Floor / Critical safety guarantee: never waivable
    if (finding.gateTier === 'floor' || finding.severity === 'critical') {
      activeFindings.push(finding);
      continue;
    }

    const findingIdLower = finding.id.toLowerCase();
    const findingFile = finding.location.file;

    const matchingWaiver = waivers.find((w) => {
      if (w.marker !== 'ux-waiver') return false;
      const scope = w.ruleOrScope.toLowerCase();
      if (!scope || scope === 'general' || scope === 'shortcut') return false;
      const fileMatches = !findingFile || findingFile === w.file;
      if (!fileMatches) return false;
      return findingIdLower.startsWith(scope) || findingIdLower.includes(scope);
    });

    if (matchingWaiver) {
      waivedFindings.push({ finding, waiver: matchingWaiver });
    } else {
      activeFindings.push(finding);
    }
  }

  return { activeFindings, waivedFindings };
}
