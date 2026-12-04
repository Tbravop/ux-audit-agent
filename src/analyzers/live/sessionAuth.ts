import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import chalk from 'chalk';
import { chromium } from 'playwright';

export function getSessionsDir(): string {
  return path.join(os.homedir(), '.ux-audit', 'sessions');
}

export function slugifyOrigin(targetUrl: string): string {
  try {
    const u = new URL(targetUrl);
    const hostPort = u.port ? `${u.hostname}-${u.port}` : u.hostname;
    return hostPort.replace(/[^a-z0-9.-]/gi, '_').toLowerCase();
  } catch {
    return 'default-session';
  }
}

export function getDefaultSessionPath(targetUrl: string): string {
  return path.join(getSessionsDir(), `${slugifyOrigin(targetUrl)}.json`);
}

export async function resolveExistingSessionPath(
  targetUrl: string,
  explicitSessionPath?: string
): Promise<string | undefined> {
  if (explicitSessionPath && explicitSessionPath.trim().length > 0) {
    const resolved = path.resolve(explicitSessionPath.trim());
    try {
      await fs.access(resolved);
      return resolved;
    } catch {
      throw new Error(`No se encontró el archivo de sesión especificado: ${resolved}`);
    }
  }

  const candidate = getDefaultSessionPath(targetUrl);
  try {
    await fs.access(candidate);
    return candidate;
  } catch {
    return undefined;
  }
}

export async function runInteractiveAuthSession(params: {
  url: string;
  sessionPath?: string;
}): Promise<string> {
  const targetUrl = params.url.trim();
  const destPath = params.sessionPath
    ? path.resolve(params.sessionPath)
    : getDefaultSessionPath(targetUrl);

  await fs.mkdir(path.dirname(destPath), { recursive: true });

  console.log('\n' + chalk.bold.cyan('=== UX AUDIT — AUTENTICACIÓN DE SESIÓN EN VIVO ==='));
  console.log(chalk.gray(`  URL objetivo: ${targetUrl}`));
  console.log(chalk.gray(`  Archivo de sesión: ${destPath}\n`));
  console.log(
    chalk.yellow(
      '  1. Se abrirá una ventana visible de Chromium.\n' +
        '  2. Inicia sesión normalmente en la aplicación (incluyendo SSO, 2FA o CAPTCHA si corresponde).\n' +
        '  3. Cuando ya estés dentro de la vista autenticada, vuelve a esta terminal y presiona ENTER.\n'
    )
  );

  const existingState = await resolveExistingSessionPath(targetUrl, params.sessionPath).catch(
    () => undefined
  );

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    ...(existingState ? { storageState: existingState } : {}),
  });
  const page = await context.newPage();

  const rl = readline.createInterface({ input, output });
  try {
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => {});
    await rl.question(
      chalk.bold.green('Presiona ENTER aquí cuando hayas completado el inicio de sesión para guardar el estado: ')
    );

    await context.storageState({ path: destPath });

    const currentUrl = page.url();
    console.log(chalk.green(`\n✓ Sesión guardada correctamente en: ${destPath}`));
    console.log(chalk.gray(`  Última URL autenticada: ${currentUrl}`));
    console.log(chalk.cyan('\nAhora puedes explorar la app autenticada en tiempo real con:'));
    console.log(chalk.bold(`  ux-audit explore --url "${currentUrl}" --session "${destPath}"\n`));
    return destPath;
  } finally {
    rl.close();
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}
