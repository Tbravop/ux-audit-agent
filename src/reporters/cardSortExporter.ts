import fs from 'node:fs/promises';
import path from 'node:path';
import type { FixPlan, UxAuditReport } from '../types/audit.js';
import { renderComponentInventoryReport } from './componentInventoryReporter.js';
import { renderHtmlReport } from './htmlReporter.js';
import { renderMarkdownReport } from './markdownReporter.js';

function csvEscape(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function renderCardSortingCsv(report: UxAuditReport): string {
  const header = ['card_id', 'label', 'current_category', 'source_view', 'description'].join(',');
  const rows = report.cardSorting.cards.map((c) =>
    [
      csvEscape(c.cardId),
      csvEscape(c.label),
      csvEscape(c.currentCategory),
      csvEscape(c.sourceView),
      csvEscape(c.description),
    ].join(',')
  );
  return [header, ...rows].join('\n');
}

export interface ExportedArtifacts {
  markdownPath: string;
  htmlPath: string;
  jsonPath: string;
  csvPath: string;
  fixPlanPath: string;
  componentInventoryPath: string;
}

export async function exportAuditArtifacts(
  report: UxAuditReport,
  fixPlan: FixPlan,
  outputDir: string
): Promise<ExportedArtifacts> {
  const resolvedOut = path.resolve(outputDir);
  await fs.mkdir(resolvedOut, { recursive: true });

  const markdownPath = path.join(resolvedOut, 'ux-audit-report.md');
  const htmlPath = path.join(resolvedOut, 'ux-audit-report.html');
  const jsonPath = path.join(resolvedOut, 'ux-audit-data.json');
  const csvPath = path.join(resolvedOut, 'card-sorting-deck.csv');
  const fixPlanPath = path.join(resolvedOut, 'ux-fix-plan.json');
  const componentInventoryPath = path.join(resolvedOut, 'component-inventory-report.md');

  await Promise.all([
    fs.writeFile(markdownPath, renderMarkdownReport(report, resolvedOut), 'utf-8'),
    fs.writeFile(htmlPath, renderHtmlReport(report, resolvedOut), 'utf-8'),
    fs.writeFile(jsonPath, JSON.stringify(report, null, 2), 'utf-8'),
    fs.writeFile(csvPath, renderCardSortingCsv(report), 'utf-8'),
    fs.writeFile(fixPlanPath, JSON.stringify(fixPlan, null, 2), 'utf-8'),
    fs.writeFile(componentInventoryPath, renderComponentInventoryReport(report), 'utf-8'),
  ]);

  return { markdownPath, htmlPath, jsonPath, csvPath, fixPlanPath, componentInventoryPath };
}
