import { spawn } from 'node:child_process';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import chalk from 'chalk';
import { chromium } from 'playwright';
import { getPackageRoot } from '../skills/skillRegistry.js';

const require = createRequire(import.meta.url);

export function getDefaultPluginTarget(): string {
  return path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ux-audit-agent');
}

async function copyDir(src: string, dest: string): Promise<void> {
  await fs.mkdir(dest, { recursive: true });
  const entries = await fs.readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      await copyDir(srcPath, destPath);
    } else {
      await fs.copyFile(srcPath, destPath);
    }
  }
}

export async function installGlobalAntigravityPlugin(
  targetDir = getDefaultPluginTarget()
): Promise<{ targetDir: string; skillsCount: number }> {
  const pkgRoot = getPackageRoot();

  await fs.rm(targetDir, { recursive: true, force: true });
  await fs.mkdir(targetDir, { recursive: true });

  await fs.copyFile(path.join(pkgRoot, 'plugin.json'), path.join(targetDir, 'plugin.json'));
  await fs.copyFile(path.join(pkgRoot, 'README.md'), path.join(targetDir, 'README.md'));

  const skillsSrc = path.join(pkgRoot, 'skills');
  await copyDir(skillsSrc, path.join(targetDir, 'skills'));

  const knowledgeSrc = path.join(pkgRoot, 'docs', 'ux-knowledge');
  await copyDir(
    knowledgeSrc,
    path.join(targetDir, 'skills', 'ux-audit', 'references')
  );

  const skillEntries = await fs.readdir(skillsSrc, { withFileTypes: true });
  const skillsCount = skillEntries.filter((e) => e.isDirectory()).length;
  return { targetDir, skillsCount };
}

function runCommandAsync(cmd: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    child.on('close', (code) => resolve(code ?? 1));
    child.on('error', () => resolve(1));
  });
}

export async function installPlaywrightChromium(): Promise<boolean> {
  try {
    const playwrightPkg = require.resolve('playwright/package.json');
    const playwrightCli = path.join(path.dirname(playwrightPkg), 'cli.js');
    if (fsSync.existsSync(playwrightCli)) {
      const code = await runCommandAsync(process.execPath, [playwrightCli, 'install', 'chromium']);
      if (code === 0) return true;
    }
  } catch {
    // Fallback to npx
  }

  const npxCode = await runCommandAsync('npx', ['playwright', 'install', 'chromium']);
  return npxCode === 0;
}

export interface DoctorCheckResult {
  nodeOk: boolean;
  nodeVersion: string;
  pluginInstalled: boolean;
  pluginPath: string;
  chromiumReady: boolean;
  chromiumPath?: string;
  geminiConfigured: boolean;
}

export async function collectDoctorDiagnostics(
  pluginDir = getDefaultPluginTarget()
): Promise<DoctorCheckResult> {
  const major = Number(process.versions.node.split('.')[0]) || 0;
  const nodeOk = major >= 20;

  const requiredPluginFiles = [
    path.join(pluginDir, 'plugin.json'),
    path.join(pluginDir, 'skills', 'ux-audit', 'SKILL.md'),
    path.join(pluginDir, 'skills', 'ux-audit', 'references', 'design-decision-trees.md'),
  ];
  const pluginInstalled = requiredPluginFiles.every((f) => fsSync.existsSync(f));

  let chromiumPath: string | undefined;
  let chromiumReady = false;
  try {
    chromiumPath = chromium.executablePath();
    chromiumReady = Boolean(chromiumPath && fsSync.existsSync(chromiumPath));
  } catch {
    chromiumReady = false;
  }

  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());

  return {
    nodeOk,
    nodeVersion: process.versions.node,
    pluginInstalled,
    pluginPath: pluginDir,
    chromiumReady,
    chromiumPath,
    geminiConfigured,
  };
}

export async function runSetupCommand(opts: {
  skipBrowser?: boolean;
  skipPlugin?: boolean;
}): Promise<void> {
  console.log('\n' + chalk.bold.cyan('=== UX AUDIT AGENT — PROTOCOLO DE INSTALACIÓN (SETUP) ==='));

  const major = Number(process.versions.node.split('.')[0]) || 0;
  if (major < 20) {
    console.log(
      chalk.red(`✗ Node.js ${process.versions.node} detectado. Se requiere Node.js >= 20.0.0.`)
    );
    process.exit(1);
  }
  console.log(chalk.green(`✓ Node.js ${process.versions.node} compatible (>= 20).`));

  if (!opts.skipPlugin) {
    console.log(chalk.cyan('\n▸ Instalando/actualizando Plugin Global de Antigravity...'));
    const { targetDir, skillsCount } = await installGlobalAntigravityPlugin();
    console.log(
      chalk.green(`✓ Plugin instalado en: ${targetDir} (${skillsCount} skills + referencias locales).`)
    );
  }

  if (!opts.skipBrowser) {
    console.log(chalk.cyan('\n▸ Verificando/descargando navegador Chromium de Playwright...'));
    const diag = await collectDoctorDiagnostics();
    if (diag.chromiumReady) {
      console.log(chalk.green(`✓ Chromium ya está instalado (${diag.chromiumPath}).`));
    } else {
      const ok = await installPlaywrightChromium();
      if (ok) {
        console.log(chalk.green('✓ Chromium de Playwright instalado correctamente.'));
      } else {
        console.log(
          chalk.yellow(
            '⚠ No se pudo descargar Chromium automáticamente. Ejecuta manualmente: npx playwright install chromium'
          )
        );
      }
    }
  }

  const finalDiag = await collectDoctorDiagnostics();
  console.log('\n' + chalk.bold('Resumen de estado:'));
  console.log(
    `  • Plugin Global Antigravity: ${finalDiag.pluginInstalled ? chalk.green('LISTO') : chalk.yellow('PENDIENTE')}`
  );
  console.log(
    `  • Playwright Chromium:         ${finalDiag.chromiumReady ? chalk.green('LISTO') : chalk.yellow('PENDIENTE')}`
  );
  console.log(
    `  • GEMINI_API_KEY (opcional):   ${finalDiag.geminiConfigured ? chalk.green('Configurada') : chalk.gray('No definida (modo determinista 100 % operativo)')}`
  );
  console.log(
    '\n' +
      chalk.gray(
        'Ejecuta `ux-audit doctor` en cualquier momento para verificar la instalación en este equipo.\n'
      )
  );
}

export async function runDoctorCommand(): Promise<void> {
  const diag = await collectDoctorDiagnostics();
  console.log('\n' + chalk.bold.cyan('=== UX AUDIT AGENT — DIAGNÓSTICO (DOCTOR) ==='));
  console.log(
    `  ${diag.nodeOk ? chalk.green('✓') : chalk.red('✗')} Node.js: ${diag.nodeVersion} (requerido >= 20)`
  );
  console.log(
    `  ${diag.pluginInstalled ? chalk.green('✓') : chalk.red('✗')} Plugin Global Antigravity: ${diag.pluginInstalled ? diag.pluginPath : `No encontrado en ${diag.pluginPath}`}`
  );
  console.log(
    `  ${diag.chromiumReady ? chalk.green('✓') : chalk.red('✗')} Playwright Chromium: ${diag.chromiumReady ? diag.chromiumPath : 'No instalado'}`
  );
  console.log(
    `  ${diag.geminiConfigured ? chalk.green('✓') : chalk.gray('•')} GEMINI_API_KEY: ${diag.geminiConfigured ? 'Configurada' : 'Opcional (sin ella funciona en modo determinista)'}`
  );

  if (!diag.pluginInstalled || !diag.chromiumReady) {
    console.log(
      '\n' +
        chalk.yellow('💡 Para completar la configuración en este equipo ejecuta:\n') +
        chalk.bold('   ux-audit setup\n')
    );
    process.exitCode = 1;
  } else {
    console.log('\n' + chalk.green('✓ Equipo listo para auditar cualquier proyecto.\n'));
  }
}
