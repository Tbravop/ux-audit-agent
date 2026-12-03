#!/usr/bin/env node
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const currentFile = fileURLToPath(import.meta.url);
const repoRoot = path.resolve(path.dirname(currentFile), '..');
const pluginTarget = path.join(os.homedir(), '.gemini', 'config', 'plugins', 'ux-audit-agent');

async function copyDir(src, dest) {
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

async function main() {
  await fs.rm(pluginTarget, { recursive: true, force: true });
  await fs.mkdir(pluginTarget, { recursive: true });

  // 1. Copy plugin manifest & README
  await fs.copyFile(path.join(repoRoot, 'plugin.json'), path.join(pluginTarget, 'plugin.json'));
  await fs.copyFile(path.join(repoRoot, 'README.md'), path.join(pluginTarget, 'README.md'));

  // 2. Copy all skills (orchestrator ux-audit + 10 specialized UX skills)
  await copyDir(path.join(repoRoot, 'skills'), path.join(pluginTarget, 'skills'));

  // 3. Bundle docs/ux-knowledge inside the orchestrator skill references/ so the plugin is 100% self-contained
  await copyDir(
    path.join(repoRoot, 'docs', 'ux-knowledge'),
    path.join(pluginTarget, 'skills', 'ux-audit', 'references')
  );

  console.log(`✓ Plugin Global de Antigravity instalado en: ${pluginTarget}`);
  console.log('  Skills instaladas: ux-audit (orquestador) + 10 skills UX especializadas + referencias docs/ux-knowledge.');
  console.log('  Ahora puedes abrir cualquier proyecto y pedirle al chat que audite UX y aplique mejoras.');
}

main().catch((err) => {
  console.error('Error instalando el plugin:', err instanceof Error ? err.message : String(err));
  process.exit(1);
});
