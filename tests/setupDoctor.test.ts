import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  collectDoctorDiagnostics,
  installGlobalAntigravityPlugin,
} from '../src/actions/setupAndDoctor.js';

describe('Setup & Doctor Installation Protocol', () => {
  let tmpPluginDir = '';

  beforeAll(async () => {
    tmpPluginDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ux-audit-plugin-test-'));
  });

  afterAll(async () => {
    await fs.rm(tmpPluginDir, { recursive: true, force: true }).catch(() => {});
  });

  it('installs the self-contained Antigravity plugin (skills + references) into any target path and validates with doctor', async () => {
    const beforeDiag = await collectDoctorDiagnostics(tmpPluginDir);
    expect(beforeDiag.pluginInstalled).toBe(false);
    expect(beforeDiag.nodeOk).toBe(true);

    const installed = await installGlobalAntigravityPlugin(tmpPluginDir);
    expect(installed.skillsCount).toBeGreaterThanOrEqual(11);

    const afterDiag = await collectDoctorDiagnostics(tmpPluginDir);
    expect(afterDiag.pluginInstalled).toBe(true);
    expect(afterDiag.chromiumReady).toBe(true);
  });
});
