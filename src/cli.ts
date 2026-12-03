#!/usr/bin/env node
import chalk from 'chalk';
import { Command } from 'commander';
import dotenv from 'dotenv';
import { runInteractiveApply } from './actions/interactiveApply.js';
import { runCollectCommand, type CollectOptions } from './agent/collectEvidence.js';
import {
  runConversationalSession,
  type ConversationalCliOptions,
} from './agent/conversationalSession.js';

dotenv.config();

const program = new Command();

program
  .name('ux-audit')
  .description(
    'Agente CLI conversacional y 100 % portable de auditoría UX/UI con 10 skills embebidas, Brief adaptativo, profundidad configurable y calificación 0–10'
  )
  .version('2.0.0');

program
  .command('chat', { isDefault: true })
  .description('Inicia la sesión conversacional interactiva de auditoría UX/UI (comando por defecto)')
  .option('-s, --src <dir>', 'Preseleccionar directorio de código fuente para la sesión conversacional')
  .option('-u, --url <url>', 'Preseleccionar URL en vivo para inspección con Playwright')
  .option('-r, --routes <paths>', 'Rutas SPA adicionales separadas por coma (ej. /Dashboard,/Tickets)')
  .option('-o, --out <dir>', 'Directorio de salida para reportes', './ux-report')
  .option('--max-files <n>', 'Máximo de archivos fuente a analizar', '100')
  .option('--max-pages <n>', 'Máximo de vistas a rastrear en vivo', '8')
  .option('--no-live', 'Omitir inspección en vivo con Playwright')
  .option('--no-ai', 'Ejecutar solo análisis determinista y skills locales sin llamar a Gemini')
  .option('-m, --model <name>', 'Modelo Gemini a utilizar (ej. gemini-2.5-flash)')
  .action(async (opts: ConversationalCliOptions) => {
    await runConversationalSession(opts);
  });

program
  .command('apply')
  .description('Revisa diffs y aplica cambios UX propuestos únicamente tras aprobación explícita')
  .requiredOption('-p, --plan <file>', 'Ruta al archivo ux-fix-plan.json generado por la auditoría')
  .option('--dry-run', 'Mostrar los diffs sin modificar ningún archivo', false)
  .action(async (opts: { plan: string; dryRun: boolean }) => {
    await runInteractiveApply({ planPath: opts.plan, dryRun: opts.dryRun });
  });

program
  .command('collect')
  .description('Recolecta evidencia técnica (código + Playwright + Árbol A11y + puntaje 0–10) en JSON para el Plugin Global de Antigravity u otros agentes')
  .option('-s, --src <dir>', 'Directorio de código fuente a analizar (ej. .)')
  .option('-u, --url <url>', 'URL en vivo para inspección con Playwright')
  .option('-r, --routes <paths>', 'Rutas SPA adicionales separadas por coma')
  .option('-t, --topics <list>', 'Temas/skills separados por coma o preset (A-E)')
  .option('-d, --depth <level>', 'Profundidad: overview | deep', 'deep')
  .option('-o, --out <dir>', 'Directorio de salida para los reportes', './ux-report')
  .option('--max-files <n>', 'Máximo de archivos fuente a analizar', '100')
  .option('--max-pages <n>', 'Máximo de vistas a rastrear en vivo', '8')
  .option('--no-live', 'Omitir inspección en vivo con Playwright')
  .option('--no-ai', 'Ejecutar solo analizadores deterministas sin llamar a Gemini')
  .option('-m, --model <name>', 'Modelo Gemini opcional')
  .action(async (opts: CollectOptions) => {
    await runCollectCommand(opts);
  });

program.parseAsync(process.argv).catch((err) => {
  console.error(chalk.red(err instanceof Error ? err.message : String(err)));
  process.exit(1);
});
