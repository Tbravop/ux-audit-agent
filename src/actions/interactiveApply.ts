import fs from 'node:fs/promises';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import chalk from 'chalk';
import { createTwoFilesPatch } from 'diff';
import { FixPlanSchema } from '../types/audit.js';

function printColoredDiff(filePath: string, before: string, after: string): void {
  const patch = createTwoFilesPatch(filePath, filePath, before, after, 'antes', 'después', {
    context: 2,
  });
  for (const line of patch.split('\n')) {
    if (line.startsWith('+++') || line.startsWith('---')) {
      console.log(chalk.bold(line));
    } else if (line.startsWith('@@')) {
      console.log(chalk.cyan(line));
    } else if (line.startsWith('+')) {
      console.log(chalk.green(line));
    } else if (line.startsWith('-')) {
      console.log(chalk.red(line));
    } else {
      console.log(chalk.gray(line));
    }
  }
}

export async function runInteractiveApply(params: {
  planPath: string;
  dryRun?: boolean;
}): Promise<{ applied: number; skipped: number }> {
  const resolvedPlanPath = path.resolve(params.planPath);
  const raw = await fs.readFile(resolvedPlanPath, 'utf-8');
  const parsed = FixPlanSchema.parse(JSON.parse(raw));

  if (!parsed.targetSrc) {
    console.log(chalk.yellow('El plan no tiene un directorio fuente (targetSrc) asociado.'));
    return { applied: 0, skipped: 0 };
  }

  if (parsed.patches.length === 0) {
    console.log(chalk.yellow('El plan no contiene parches para aplicar.'));
    return { applied: 0, skipped: 0 };
  }

  console.log(chalk.bold.cyan(`\nPlan de mejoras UX (${parsed.patches.length} propuesta(s)):`));
  console.log(chalk.gray(`Directorio objetivo: ${parsed.targetSrc}`));
  if (params.dryRun) {
    console.log(chalk.yellow('Modo --dry-run activo: no se modificará ningún archivo.\n'));
  }

  const rl = params.dryRun ? null : readline.createInterface({ input, output });
  let applied = 0;
  let skipped = 0;
  let applyAll = false;

  try {
    for (let i = 0; i < parsed.patches.length; i++) {
      const patch = parsed.patches[i];
      const fullPath = path.resolve(parsed.targetSrc, patch.filePath);

      let currentContent: string;
      try {
        currentContent = await fs.readFile(fullPath, 'utf-8');
      } catch {
        console.log(chalk.red(`\n[${i + 1}/${parsed.patches.length}] Archivo no encontrado: ${patch.filePath}`));
        skipped++;
        continue;
      }

      if (!currentContent.includes(patch.searchBlock)) {
        console.log(
          chalk.yellow(
            `\n[${i + 1}/${parsed.patches.length}] Omitido (${patch.id}): el bloque original cambió o ya fue aplicado en ${patch.filePath}.`
          )
        );
        skipped++;
        continue;
      }

      const updatedContent = currentContent.replace(patch.searchBlock, patch.replaceBlock);

      console.log(
        `\n${chalk.bold(`[${i + 1}/${parsed.patches.length}]`)} ${chalk.magenta(patch.severity.toUpperCase())} — ${chalk.bold(patch.title)}`
      );
      console.log(chalk.gray(`Hallazgo: ${patch.findingId} | Archivo: ${patch.filePath}`));
      console.log(chalk.gray(`Motivo UX: ${patch.rationale}\n`));
      printColoredDiff(patch.filePath, currentContent, updatedContent);

      if (params.dryRun) {
        skipped++;
        continue;
      }

      let decision = 'y';
      if (!applyAll && rl) {
        const answer = await rl.question(
          chalk.bold.white('\n¿Aplicar este cambio? [y] Sí / [n] No / [a] Aplicar restantes / [q] Salir: ')
        );
        decision = answer.trim().toLowerCase() || 'n';
      }

      if (decision === 'q') {
        console.log(chalk.yellow('\nEjecución detenida por el usuario.'));
        skipped += parsed.patches.length - i;
        break;
      }

      if (decision === 'a') {
        applyAll = true;
        decision = 'y';
      }

      if (decision === 'y' || decision === 's' || decision === 'si' || decision === 'sí') {
        await fs.writeFile(fullPath, updatedContent, 'utf-8');
        console.log(chalk.green(`✔ Cambio aplicado en ${patch.filePath}`));
        applied++;
      } else {
        console.log(chalk.gray(`↷ Cambio omitido en ${patch.filePath}`));
        skipped++;
      }
    }
  } finally {
    rl?.close();
  }

  console.log(
    chalk.bold(
      `\nResumen apply: ${chalk.green(`${applied} aplicado(s)`)} · ${chalk.yellow(`${skipped} omitido(s)`)}`
    )
  );
  return { applied, skipped };
}
