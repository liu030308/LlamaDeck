const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('api', {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    save: (partial) => ipcRenderer.invoke('settings:save', partial),
    getDataDir: () => ipcRenderer.invoke('settings:getDataDir'),
    exportBackup: () => ipcRenderer.invoke('settings:exportBackup'),
    importBackup: () => ipcRenderer.invoke('settings:importBackup'),
    selectFolder: (title) => ipcRenderer.invoke('dialog:selectFolder', title),
    selectFile: (options) => ipcRenderer.invoke('dialog:selectFile', options),
    openPath: (targetPath) => ipcRenderer.invoke('shell:openPath', targetPath),
    showInFolder: (targetPath) => ipcRenderer.invoke('shell:showItemInFolder', targetPath),
    openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  },
  appInfo: {
    get: () => ipcRenderer.invoke('app:getInfo'),
  },
  updater: {
    check: () => ipcRenderer.invoke('updater:check'),
    download: (payload) => ipcRenderer.invoke('updater:download', payload),
    launchNewVersion: (exePath) => ipcRenderer.invoke('updater:launchNewVersion', exePath),
    onDownloadProgress: (cb) => subscribe('updater:downloadProgress', cb),
  },
  monitor: {
    getOnce: () => ipcRenderer.invoke('monitor:getOnce'),
    onUpdate: (cb) => subscribe('monitor:update', cb),
  },
  hardware: {
    probe: () => ipcRenderer.invoke('hardware:probe'),
  },
  network: {
    getLanInfo: () => ipcRenderer.invoke('network:getLanInfo'),
    openFirewallPort: (port) => ipcRenderer.invoke('network:openFirewallPort', port),
  },
  models: {
    scan: () => ipcRenderer.invoke('models:scan'),
    importFiles: () => ipcRenderer.invoke('models:import'),
    removeImported: (filePath) => ipcRenderer.invoke('models:removeImported', filePath),
    delete: (filePath) => ipcRenderer.invoke('models:delete', filePath),
    searchHf: (query) => ipcRenderer.invoke('models:searchHf', query),
    getHfFiles: (repoId) => ipcRenderer.invoke('models:getHfFiles', repoId),
    downloadHfFile: (payload) => ipcRenderer.invoke('models:downloadHfFile', payload),
    cancelDownload: (id) => ipcRenderer.invoke('download:cancel', id),
    onDownloadProgress: (cb) => subscribe('models:downloadProgress', cb),
  },
  presets: {
    list: () => ipcRenderer.invoke('presets:list'),
    save: (preset) => ipcRenderer.invoke('presets:save', preset),
    delete: (id) => ipcRenderer.invoke('presets:delete', id),
  },
  environment: {
    listEngines: () => ipcRenderer.invoke('env:listEngines'),
    fetchReleases: () => ipcRenderer.invoke('env:fetchReleases'),
    downloadRelease: (payload) => ipcRenderer.invoke('env:downloadRelease', payload),
    onDownloadProgress: (cb) => subscribe('env:downloadProgress', cb),
  },
  runner: {
    start: (config) => ipcRenderer.invoke('runner:start', config),
    stop: () => ipcRenderer.invoke('runner:stop'),
    status: () => ipcRenderer.invoke('runner:status'),
    clearLogs: () => ipcRenderer.invoke('runner:clearLogs'),
    onLog: (cb) => subscribe('runner:log', cb),
    onStatus: (cb) => subscribe('runner:status', cb),
  },
  stats: {
    get: () => ipcRenderer.invoke('stats:get'),
    setTracking: (enabled) => ipcRenderer.invoke('stats:setTracking', enabled),
    record: (payload) => ipcRenderer.invoke('stats:record', payload),
    reset: () => ipcRenderer.invoke('stats:reset'),
    onUpdate: (cb) => subscribe('stats:update', cb),
  },
});
