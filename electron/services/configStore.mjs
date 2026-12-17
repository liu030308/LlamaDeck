import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { app } from 'electron';

const defaultBaseDir = path.join(os.homedir(), 'LlamaDeck');

const CURRENT_SCHEMA_VERSION = 1;

const DEFAULT_SETTINGS = {
  schemaVersion: CURRENT_SCHEMA_VERSION,
  modelsDir: path.join(defaultBaseDir, 'models'),
  enginesDir: path.join(defaultBaseDir, 'engines'),
  llamaServerPath: '',
  activeEngineName: '',
  defaultHost: '127.0.0.1',
  defaultPort: 8080,
  hfEndpoint: 'https://huggingface.co',
  tokenTrackingEnabled: true,
  autoScanModels: true,
  importedModels: [],
  autoCheckUpdates: true,
  updateRepo: 'liu030308/LlamaDeck',
};

const DEFAULT_STATS = {
  daily: {}, // { 'YYYY-MM-DD': { inputTokens: number, outputTokens: number, requests: number } }
  lastInputSpeed: 0,
  lastOutputSpeed: 0,
};

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class ConfigStore {
  constructor() {
    this.dataDir = app.getPath('userData');
    this.settingsPath = path.join(this.dataDir, 'settings.json');
    this.presetsPath = path.join(this.dataDir, 'presets.json');
    this.statsPath = path.join(this.dataDir, 'token-stats.json');

    fs.mkdirSync(this.dataDir, { recursive: true });
    this.settings = this.#loadSettingsWithMigration();
    this.presets = this.#loadJson(this.presetsPath, []);
    this.stats = this.#loadJson(this.statsPath, DEFAULT_STATS);

    // Ensure default model & engine directories exist
    try {
      if (this.settings.modelsDir) fs.mkdirSync(this.settings.modelsDir, { recursive: true });
      if (this.settings.enginesDir) fs.mkdirSync(this.settings.enginesDir, { recursive: true });
    } catch {
      // Ignore if custom path is temporarily unavailable
    }
  }

  #loadSettingsWithMigration() {
    try {
      if (fs.existsSync(this.settingsPath)) {
        const parsed = JSON.parse(fs.readFileSync(this.settingsPath, 'utf-8'));
        const merged = { ...DEFAULT_SETTINGS, ...parsed, schemaVersion: CURRENT_SCHEMA_VERSION };
        if (!Array.isArray(merged.importedModels)) {
          merged.importedModels = [];
        }
        // Keep a safety backup whenever migrating from an older schema
        if ((parsed.schemaVersion || 0) < CURRENT_SCHEMA_VERSION) {
          const backupPath = path.join(this.dataDir, 'settings.backup.json');
          fs.copyFileSync(this.settingsPath, backupPath);
          this.#saveJson(this.settingsPath, merged);
        }
        return merged;
      }
    } catch {
      // Fall back to default on corrupted JSON
    }
    return structuredClone(DEFAULT_SETTINGS);
  }

  getDataDir() {
    return this.dataDir;
  }

  exportBackup() {
    return {
      app: 'LlamaDeck',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      settings: this.getSettings(),
      presets: this.getPresets(),
      stats: this.stats,
    };
  }

  importBackup(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('無效的備份檔案格式');
    }
    if (payload.settings && typeof payload.settings === 'object') {
      this.settings = {
        ...DEFAULT_SETTINGS,
        ...this.settings,
        ...payload.settings,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      };
      this.#saveJson(this.settingsPath, this.settings);
    }
    if (Array.isArray(payload.presets)) {
      this.presets = payload.presets;
      this.#saveJson(this.presetsPath, this.presets);
    }
    if (payload.stats && typeof payload.stats === 'object') {
      this.stats = { ...DEFAULT_STATS, ...payload.stats };
      this.#saveJson(this.statsPath, this.stats);
    }
    return {
      settings: this.getSettings(),
      presets: this.getPresets(),
      stats: this.getTokenStats(),
    };
  }

  #loadJson(filePath, fallback) {
    try {
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        if (Array.isArray(fallback)) {
          return Array.isArray(parsed) ? parsed : fallback;
        }
        return { ...fallback, ...parsed };
      }
    } catch {
      // Fall back to default on corrupted JSON
    }
    return structuredClone(fallback);
  }

  #saveJson(filePath, data) {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
  }

  getSettings() {
    return { ...this.settings };
  }

  saveSettings(partial) {
    this.settings = { ...this.settings, ...partial };
    try {
      if (this.settings.modelsDir) fs.mkdirSync(this.settings.modelsDir, { recursive: true });
      if (this.settings.enginesDir) fs.mkdirSync(this.settings.enginesDir, { recursive: true });
    } catch {
      // Ignore invalid directory creation errors
    }
    this.#saveJson(this.settingsPath, this.settings);
    return this.getSettings();
  }

  addImportedModels(filePaths) {
    const existing = Array.isArray(this.settings.importedModels) ? this.settings.importedModels : [];
    const set = new Set(existing.map((p) => path.normalize(p)));
    for (const p of filePaths || []) {
      if (p && /\.gguf$/i.test(p)) {
        set.add(path.normalize(p));
      }
    }
    this.settings.importedModels = [...set];
    this.#saveJson(this.settingsPath, this.settings);
    return this.settings.importedModels;
  }

  removeImportedModel(filePath) {
    const target = path.normalize(filePath || '').toLowerCase();
    const existing = Array.isArray(this.settings.importedModels) ? this.settings.importedModels : [];
    this.settings.importedModels = existing.filter((p) => path.normalize(p).toLowerCase() !== target);
    this.#saveJson(this.settingsPath, this.settings);
    return this.settings.importedModels;
  }

  getPresets() {
    return [...this.presets];
  }

  savePreset(preset) {
    const id = preset.id || `preset_${Date.now()}`;
    const item = { ...preset, id, updatedAt: Date.now() };
    const idx = this.presets.findIndex((p) => p.id === id);
    if (idx >= 0) {
      this.presets[idx] = item;
    } else {
      this.presets.unshift(item);
    }
    this.#saveJson(this.presetsPath, this.presets);
    return this.getPresets();
  }

  deletePreset(id) {
    this.presets = this.presets.filter((p) => p.id !== id);
    this.#saveJson(this.presetsPath, this.presets);
    return this.getPresets();
  }

  getTokenStats() {
    return {
      daily: this.stats.daily || {},
      lastInputSpeed: this.stats.lastInputSpeed || 0,
      lastOutputSpeed: this.stats.lastOutputSpeed || 0,
      enabled: this.settings.tokenTrackingEnabled !== false,
    };
  }

  setTokenTracking(enabled) {
    this.saveSettings({ tokenTrackingEnabled: Boolean(enabled) });
    return this.getTokenStats();
  }

  recordTokenUsage({ inputTokens = 0, outputTokens = 0, inputSpeed, outputSpeed, requests = 1 }) {
    if (this.settings.tokenTrackingEnabled === false) {
      return this.getTokenStats();
    }
    const key = getTodayKey();
    if (!this.stats.daily[key]) {
      this.stats.daily[key] = { inputTokens: 0, outputTokens: 0, requests: 0 };
    }
    const inTok = Math.max(0, Math.round(inputTokens));
    const outTok = Math.max(0, Math.round(outputTokens));
    this.stats.daily[key].inputTokens += inTok;
    this.stats.daily[key].outputTokens += outTok;
    this.stats.daily[key].requests += requests;

    if (typeof inputSpeed === 'number' && Number.isFinite(inputSpeed) && inputSpeed >= 0) {
      this.stats.lastInputSpeed = Number(inputSpeed.toFixed(2));
    }
    if (typeof outputSpeed === 'number' && Number.isFinite(outputSpeed) && outputSpeed >= 0) {
      this.stats.lastOutputSpeed = Number(outputSpeed.toFixed(2));
    }
    this.#saveJson(this.statsPath, this.stats);
    return this.getTokenStats();
  }

  resetTokenStats() {
    this.stats = structuredClone(DEFAULT_STATS);
    this.#saveJson(this.statsPath, this.stats);
    return this.getTokenStats();
  }
}
