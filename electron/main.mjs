import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, dialog, shell } from 'electron';
import { ConfigStore } from './services/configStore.mjs';
import { SystemMonitor } from './services/systemMonitor.mjs';
import { LlamaRunner } from './services/llamaRunner.mjs';
import { DownloadManager } from './services/downloader.mjs';
import { probeHardware } from './services/hardwareProbe.mjs';
import { scanLocalModels } from './services/modelScanner.mjs';
import { getLanInfo, openFirewallPort } from './services/networkInfo.mjs';
import { checkForUpdates, getUpdateDestPath } from './services/updater.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Prevent Chromium GPU process crashes on hybrid/virtual display adapters
// (Does not affect llama-server CUDA/Vulkan GPU acceleration)
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('disable-gpu-sandbox');
app.commandLine.appendSwitch('in-process-gpu');
app.commandLine.appendSwitch('no-sandbox');

let mainWindow = null;
let configStore = null;
let llamaRunner = null;
let systemMonitor = null;
let downloadManager = null;

function sendToRenderer(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'build', 'icon.ico');
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 1024,
    minHeight: 680,
    frame: false,
    backgroundColor: '#111318',
    title: 'LlamaDeck',
    ...(fs.existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const isDev = !app.isPackaged && process.env.NODE_ENV !== 'production';
  const distIndex = path.join(__dirname, '..', 'dist', 'index.html');

  if (isDev && process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (isDev && !fs.existsSync(distIndex)) {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(distIndex);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpc() {
  // Window controls
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false);

  // Settings & dialogs
  ipcMain.handle('settings:get', () => configStore.getSettings());
  ipcMain.handle('settings:save', (_e, partial) => configStore.saveSettings(partial));
  ipcMain.handle('settings:getDataDir', () => configStore.getDataDir());
  ipcMain.handle('settings:exportBackup', async () => {
    const res = await dialog.showSaveDialog(mainWindow, {
      title: '匯出 LlamaDeck 設定備份',
      defaultPath: `llamadeck-backup-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return { saved: false };
    fs.writeFileSync(res.filePath, JSON.stringify(configStore.exportBackup(), null, 2), 'utf-8');
    return { saved: true, filePath: res.filePath };
  });
  ipcMain.handle('settings:importBackup', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '匯入 LlamaDeck 設定備份',
      filters: [{ name: 'JSON Backup', extensions: ['json'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return { restored: false };
    const parsed = JSON.parse(fs.readFileSync(res.filePaths[0], 'utf-8'));
    const restored = configStore.importBackup(parsed);
    sendToRenderer('stats:update', restored.stats);
    return { restored: true, ...restored };
  });

  // App info & Updater
  ipcMain.handle('app:getInfo', () => ({
    name: 'LlamaDeck',
    version: app.getVersion(),
    author: 'J.-W. Liu',
    dataDir: configStore.getDataDir(),
    isPackaged: app.isPackaged,
    isPortable: Boolean(process.env.PORTABLE_EXECUTABLE_DIR),
  }));
  ipcMain.handle('updater:check', async () => {
    const { updateRepo } = configStore.getSettings();
    return checkForUpdates({
      currentVersion: app.getVersion(),
      repo: updateRepo || 'liu030308/LlamaDeck',
    });
  });
  ipcMain.handle('updater:download', async (_e, { id, assetName, downloadUrl }) => {
    const destPath = getUpdateDestPath(assetName);
    return downloadManager.downloadFile({
      id,
      url: downloadUrl,
      destPath,
      onProgress: (p) => sendToRenderer('updater:downloadProgress', { ...p, assetName, destPath }),
    });
  });
  ipcMain.handle('updater:launchNewVersion', async (_e, exePath) => {
    if (!exePath || !fs.existsSync(exePath)) {
      throw new Error('找不到下載的新版本執行檔');
    }
    await llamaRunner?.stop();
    await shell.openPath(exePath);
    app.quit();
    return true;
  });
  ipcMain.handle('dialog:selectFolder', async (_e, title = '選擇資料夾') => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title,
      properties: ['openDirectory', 'createDirectory'],
    });
    return res.canceled ? null : res.filePaths[0];
  });
  ipcMain.handle('dialog:selectFile', async (_e, options = {}) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: options.title || '選擇檔案',
      filters: options.filters || [{ name: 'All Files', extensions: ['*'] }],
      properties: ['openFile'],
    });
    return res.canceled ? null : res.filePaths[0];
  });
  ipcMain.handle('shell:openPath', async (_e, targetPath) => {
    if (targetPath && fs.existsSync(targetPath)) {
      await shell.openPath(targetPath);
      return true;
    }
    return false;
  });
  ipcMain.handle('shell:showItemInFolder', (_e, targetPath) => {
    if (targetPath && fs.existsSync(targetPath)) {
      shell.showItemInFolder(targetPath);
      return true;
    }
    return false;
  });
  ipcMain.handle('shell:openExternal', async (_e, url) => {
    if (url && /^https?:\/\//i.test(url)) {
      await shell.openExternal(url);
      return true;
    }
    return false;
  });

  // Monitor & Hardware
  ipcMain.handle('monitor:getOnce', () => systemMonitor.sampleOnce());
  ipcMain.handle('hardware:probe', () => probeHardware());

  // Network / LAN
  ipcMain.handle('network:getLanInfo', () => getLanInfo());
  ipcMain.handle('network:openFirewallPort', (_e, port) => openFirewallPort(port));

  // Models
  ipcMain.handle('models:scan', () => {
    const { modelsDir, importedModels } = configStore.getSettings();
    return scanLocalModels(modelsDir, importedModels);
  });
  ipcMain.handle('models:import', async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '匯入 GGUF 模型檔案（可複選）',
      filters: [{ name: 'GGUF Models', extensions: ['gguf'] }],
      properties: ['openFile', 'multiSelections'],
    });
    if (res.canceled || res.filePaths.length === 0) {
      return { importedCount: 0, models: scanLocalModels(configStore.getSettings().modelsDir, configStore.getSettings().importedModels) };
    }
    configStore.addImportedModels(res.filePaths);
    const { modelsDir, importedModels } = configStore.getSettings();
    return { importedCount: res.filePaths.length, models: scanLocalModels(modelsDir, importedModels) };
  });
  ipcMain.handle('models:removeImported', (_e, filePath) => {
    configStore.removeImportedModel(filePath);
    return true;
  });
  ipcMain.handle('models:delete', (_e, filePath) => {
    if (filePath && fs.existsSync(filePath) && /\.gguf$/i.test(filePath)) {
      fs.unlinkSync(filePath);
      configStore.removeImportedModel(filePath);
      return true;
    }
    return false;
  });
  ipcMain.handle('models:searchHf', (_e, query) => {
    const { hfEndpoint } = configStore.getSettings();
    return downloadManager.searchHuggingFace({ query, endpoint: hfEndpoint });
  });
  ipcMain.handle('models:getHfFiles', (_e, repoId) => {
    const { hfEndpoint } = configStore.getSettings();
    return downloadManager.getHfModelFiles({ repoId, endpoint: hfEndpoint });
  });
  ipcMain.handle('models:downloadHfFile', async (_e, { id, filename, downloadUrl, repoId }) => {
    const { modelsDir } = configStore.getSettings();
    const safeRepo = (repoId || 'hf').replace(/[^\w.-]+/g, '_');
    const destPath = path.join(modelsDir, safeRepo, filename);
    return downloadManager.downloadFile({
      id,
      url: downloadUrl,
      destPath,
      onProgress: (p) => sendToRenderer('models:downloadProgress', { ...p, filename, repoId }),
    });
  });
  ipcMain.handle('download:cancel', (_e, id) => downloadManager.cancel(id));

  // Presets
  ipcMain.handle('presets:list', () => configStore.getPresets());
  ipcMain.handle('presets:save', (_e, preset) => configStore.savePreset(preset));
  ipcMain.handle('presets:delete', (_e, id) => configStore.deletePreset(id));

  // Environment (llama.cpp engines)
  ipcMain.handle('env:listEngines', () => {
    const { enginesDir } = configStore.getSettings();
    return downloadManager.listInstalledEngines(enginesDir);
  });
  ipcMain.handle('env:fetchReleases', () => downloadManager.fetchLlamaReleases());
  ipcMain.handle('env:downloadRelease', async (_e, { id, tagName, assetName, downloadUrl }) => {
    const { enginesDir } = configStore.getSettings();
    const result = await downloadManager.downloadAndExtractEngine({
      id,
      tagName,
      assetName,
      downloadUrl,
      enginesDir,
      onProgress: (p) => sendToRenderer('env:downloadProgress', { ...p, tagName, assetName }),
    });
    // Automatically set as active server path
    configStore.saveSettings({
      llamaServerPath: result.serverPath,
      activeEngineName: result.engineName,
    });
    return result;
  });

  // Runner
  ipcMain.handle('runner:start', (_e, config) => llamaRunner.start(config));
  ipcMain.handle('runner:stop', () => llamaRunner.stop());
  ipcMain.handle('runner:status', () => llamaRunner.getStatus());
  ipcMain.handle('runner:clearLogs', () => {
    llamaRunner.clearLogs();
    return true;
  });

  // Token stats
  ipcMain.handle('stats:get', () => configStore.getTokenStats());
  ipcMain.handle('stats:setTracking', (_e, enabled) => {
    const updated = configStore.setTokenTracking(enabled);
    sendToRenderer('stats:update', updated);
    return updated;
  });
  ipcMain.handle('stats:record', (_e, payload) => {
    const updated = configStore.recordTokenUsage(payload);
    sendToRenderer('stats:update', updated);
    return updated;
  });
  ipcMain.handle('stats:reset', () => {
    const updated = configStore.resetTokenStats();
    sendToRenderer('stats:update', updated);
    return updated;
  });
}

app.whenReady().then(() => {
  configStore = new ConfigStore();
  llamaRunner = new LlamaRunner();
  downloadManager = new DownloadManager();
  systemMonitor = new SystemMonitor(configStore, llamaRunner);

  llamaRunner.setCallbacks({
    onLog: (entry) => sendToRenderer('runner:log', entry),
    onStatus: (status) => sendToRenderer('runner:status', status),
  });

  registerIpc();
  createWindow();

  systemMonitor.start(
    (metrics) => sendToRenderer('monitor:update', metrics),
    (stats) => sendToRenderer('stats:update', stats)
  );
});

app.on('window-all-closed', async () => {
  systemMonitor?.stop();
  await llamaRunner?.stop();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', async () => {
  systemMonitor?.stop();
  await llamaRunner?.stop();
});
