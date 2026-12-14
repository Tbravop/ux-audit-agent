#!/usr/bin/env node
import chalk from 'chalk';
import { Command } from 'commander';
import dotenv from 'dotenv';
import { runInteractiveApply } from './actions/interactiveApply.js';
import { runDoctorCommand, runSetupCommand } from './actions/setupAndDoctor.js';
import {
  runCollectCommand,
  runExploreCommand,
  type CollectOptions,
  type ExploreCliOptions,
} from './agent/collectEvidence.js';
import {
  runConversationalSession,
  type ConversationalCliOptions,
} from './agent/conversationalSession.js';
import { runInteractiveAuthSession } from './analyzers/live/sessionAuth.js';

dotenv.config();

const program = new Command();

program
  .name('ux-audit')
  .description(
    'Agente CLI conversacional y 100 % portable de auditoría UX/UI con 12 skills embebidas (incl. Pulido Anti-AI-Slop y Motion Craft), 13 skills deterministas, exploración en tiempo real y calificación 0–10'
  )
  .version('2.5.0');

program
  .command('chat', { isDefault: true })
  .description('Inicia la sesión conversacional interactiva de auditoría UX/UI (comando por defecto)')
  .option('-s, --src <dir>', 'Preseleccionar directorio de código fuente para la sesión conversacional')
  .option('-u, --url <url>', 'Preseleccionar URL en vivo para inspección con Playwright')
  .option('-r, --routes <paths>', 'Rutas SPA adicionales separadas por coma (ej. /Dashboard,/Tickets)')
  .option('-o, --out <dir>', 'Directorio de salida para reportes', './ux-report')
  .option('--max-files <n>', 'Máximo de archivos fuente a analizar', '200')
  .option('--max-pages <n>', 'Máximo de vistas a rastrear en vivo', '25')
  .option('--headed', 'Abrir navegador visible en tiempo real durante la inspección', false)
  .option('--slow-mo <ms>', 'Retardo en milisegundos entre acciones en modo visible (ej. 200)')
  .option('--session <file>', 'Archivo de sesión autenticada (storageState.json) creado con ux-audit auth')
  .option('--explore-flows', 'Activar pruebas interactivas en vivo (Tab, controles muertos, Escape, formularios)')
  .option('--no-live', 'Omitir inspección en vivo con Playwright')
  .option('--no-ai', 'Ejecutar solo análisis determinista y skills locales sin llamar a Gemini')
  .option('-m, --model <name>', 'Modelo Gemini a utilizar (ej. gemini-2.5-flash)')
  .action(async (opts: ConversationalCliOptions) => {
    await runConversationalSession(opts);
  });

program
  .command('auth')
  .description('Abre un navegador visible para iniciar sesión manualmente y guarda el estado autenticado para futuras exploraciones')
  .requiredOption('-u, --url <url>', 'URL de inicio de sesión o entrada de la aplicación')
  .option('--session <file>', 'Ruta personalizada para guardar el archivo storageState.json')
  .action(async (opts: { url: string; session?: string }) => {
    await runInteractiveAuthSession({ url: opts.url, sessionPath: opts.session });
  });

program
  .command('explore')
  .description('Explora una aplicación en tiempo real con navegador visible, flujos interactivos (Tab, clics, Escape, formularios) y calificación UX 0–10')
  .requiredOption('-u, --url <url>', 'URL de la aplicación en vivo a explorar')
  .option('-s, --src <dir>', 'Directorio de código fuente opcional para cruzar rutas SPA y análisis estático')
  .option('-r, --routes <paths>', 'Rutas SPA adicionales separadas por coma (ej. /Dashboard,/Tickets)')
  .option('-t, --topics <list>', 'Temas/skills separados por coma o preset (A-F)')
  .option('-c, --components <list>', 'Filtrar por tipo de componente (button,menu-navigation,dropdown-select,modal-dialog,tabs,form-input,data-table,tooltip-popover,accordion,toast-alert)')
  .option('-d, --depth <level>', 'Profundidad: overview | deep', 'deep')
  .option('-o, --out <dir>', 'Directorio de salida para los reportes', './ux-report')
  .option('--max-files <n>', 'Máximo de archivos fuente a analizar', '200')
  .option('--max-pages <n>', 'Máximo de vistas a explorar en vivo', '25')
  .option('--slow-mo <ms>', 'Retardo en ms entre acciones en modo visible (por defecto 180ms)')
  .option('--session <file>', 'Archivo de sesión autenticada (storageState.json); si se omite, intenta cargar la sesión guardada para ese dominio')
  .option('--headless', 'Ejecutar la exploración interactiva sin abrir ventana visible', false)
  .option('--no-ai', 'Ejecutar solo análisis determinista sin llamar a Gemini')
  .option('-m, --model <name>', 'Modelo Gemini opcional')
  .action(async (opts: ExploreCliOptions) => {
    await runExploreCommand(opts);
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
  .command('setup')
  .description('Protocolo de instalación en este equipo: sincroniza el Plugin Global de Antigravity y descarga Playwright Chromium')
  .option('--skip-browser', 'Omitir instalación de Playwright Chromium', false)
  .option('--skip-plugin', 'Omitir sincronización del Plugin Global de Antigravity', false)
  .action(async (opts: { skipBrowser?: boolean; skipPlugin?: boolean }) => {
    await runSetupCommand(opts);
  });

program
  .command('doctor')
  .description('Verifica Node.js >= 20, Plugin Global de Antigravity, Playwright Chromium y GEMINI_API_KEY')
  .action(async () => {
    await runDoctorCommand();
  });

program
  .command('collect')
  .description('Recolecta evidencia técnica (código + Playwright + Árbol A11y + flujos en vivo + puntaje 0–10) en JSON para el Plugin Global de Antigravity u otros agentes')
  .option('-s, --src <dir>', 'Directorio de código fuente a analizar (ej. .)')
  .option('-u, --url <url>', 'URL en vivo para inspección con Playwright')
  .option('-r, --routes <paths>', 'Rutas SPA adicionales separadas por coma')
  .option('-t, --topics <list>', 'Temas/skills separados por coma o preset (A-F)')
  .option('-c, --components <list>', 'Filtrar por tipo de componente (button,menu-navigation,dropdown-select,modal-dialog,tabs,form-input,data-table,tooltip-popover,accordion,toast-alert)')
  .option('-d, --depth <level>', 'Profundidad: overview | deep', 'deep')
  .option('-o, --out <dir>', 'Directorio de salida para los reportes', './ux-report')
  .option('--max-files <n>', 'Máximo de archivos fuente a analizar', '200')
  .option('--max-pages <n>', 'Máximo de vistas a rastrear en vivo', '25')
  .option('--headed', 'Abrir navegador visible en tiempo real durante la recolección', false)
  .option('--slow-mo <ms>', 'Retardo en ms entre acciones en modo visible')
  .option('--session <file>', 'Archivo de sesión autenticada (storageState.json)')
  .option('--explore-flows', 'Activar pruebas interactivas en vivo (Tab, controles muertos, Escape, formularios)')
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
