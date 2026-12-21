import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadSettings, saveSettings } from '../src/shared/settings';

const settingsKey = 'printpilot_capture_settings_v1';
let storage: Record<string, unknown>;

beforeEach(() => {
  storage = {};
  vi.stubGlobal('chrome', {
    storage: {
      sync: {
        get: async (keys: string[]) => Object.fromEntries(keys.map((key) => [key, storage[key]])),
        set: async (values: Record<string, unknown>) => {
          Object.assign(storage, values);
        },
      },
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe('PrintPilot integration settings', () => {
  it('defaults to manual handoff on port 5077', async () => {
    await expect(loadSettings()).resolves.toMatchObject({
      autoSendToPrintPilot: false,
      printPilotBridgeUrl: 'http://127.0.0.1:5077',
    });
  });

  it('updates the old default port and keeps auto-send off after upgrading', async () => {
    storage[settingsKey] = { printPilotBridgeUrl: 'http://127.0.0.1:47891', autoSendToPrintPilot: true };
    await expect(loadSettings()).resolves.toMatchObject({
      autoSendToPrintPilot: false,
      printPilotBridgeUrl: 'http://127.0.0.1:5077',
    });
    await saveSettings({ printPilotBridgeUrl: 'http://127.0.0.1:47891' });
    await expect(loadSettings()).resolves.toMatchObject({
      printPilotBridgeUrl: 'http://127.0.0.1:47891',
    });
  });

  it('keeps an existing custom bridge address', async () => {
    storage[settingsKey] = { printPilotBridgeUrl: 'http://localhost:50000', autoSendToPrintPilot: true };
    await expect(loadSettings()).resolves.toMatchObject({
      printPilotBridgeUrl: 'http://localhost:50000',
      autoSendToPrintPilot: false,
    });
  });

  it('uses the default when only an older build stored the auto-send flag', async () => {
    storage[settingsKey] = { printPilotBridgeUrl: 'http://127.0.0.1:5077', autoSendToPrintPilot: true };
    await expect(loadSettings()).resolves.toMatchObject({ autoSendToPrintPilot: false });
  });

  it.each([true, false])('keeps explicit auto-send %s across unrelated saves', async (autoSendToPrintPilot) => {
    await saveSettings({ autoSendToPrintPilot });
    await saveSettings({ trimSideMargins: false });
    await expect(loadSettings()).resolves.toMatchObject({
      autoSendToPrintPilot,
      trimSideMargins: false,
    });
  });
});
