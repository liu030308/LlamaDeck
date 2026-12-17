export type NavTab = 'home' | 'models' | 'run' | 'monitor' | 'environment' | 'hardware' | 'settings';

export interface AppSettings {
  modelsDir: string;
  enginesDir: string;
  llamaServerPath: string;
  activeEngineName: string;
  defaultHost: string;
  defaultPort: number;
  hfEndpoint: string;
  tokenTrackingEnabled: boolean;
  autoScanModels: boolean;
  importedModels?: string[];
  autoCheckUpdates?: boolean;
  updateRepo?: string;
}

export interface AppInfo {
  name: string;
  version: string;
  author: string;
  dataDir: string;
  isPackaged: boolean;
  isPortable: boolean;
}

export interface UpdateCheckResult {
  status: 'update-available' | 'up-to-date' | 'no-release' | 'error';
  currentVersion: string;
  latestVersion: string;
  tagName?: string;
  releaseName?: string;
  releaseNotes?: string;
  publishedAt?: string;
  repo: string;
  htmlUrl: string;
  message?: string;
  downloadAsset?: {
    name: string;
    size: number;
    downloadUrl: string;
  } | null;
}

export interface SystemMetrics {
  timestamp: number;
  cpu: {
    percent: number;
    cores: number;
    model: string;
  };
  ram: {
    usedGB: number;
    totalGB: number;
    freeGB: number;
    percent: number;
  };
  gpu: {
    available: boolean;
    name: string;
    utilization: number;
    vramUsedGB: number;
    vramTotalGB: number;
    vramFreeGB: number;
    vramPercent: number;
    temperature: number;
    powerWatts: number;
  };
}

export interface LocalModel {
  id: string;
  name: string;
  filename: string;
  path: string;
  relativePath: string;
  sizeBytes: number;
  sizeGB: number;
  quantization: string;
  paramSize: string;
  modifiedAt: number;
  imported?: boolean;
}

export interface HfModelItem {
  id: string;
  author: string;
  name: string;
  downloads: number;
  likes: number;
  lastModified: string;
  tags: string[];
}

export interface HfModelFile {
  path: string;
  filename: string;
  size: number;
  downloadUrl: string;
}

export interface DownloadProgress {
  id: string;
  status: 'downloading' | 'extracting' | 'completed' | 'cancelled' | 'error';
  downloadedBytes?: number;
  totalBytes?: number;
  percent?: number;
  speedBps?: number;
  filename?: string;
  repoId?: string;
  tagName?: string;
  assetName?: string;
  destPath?: string;
  serverPath?: string;
  engineName?: string;
  error?: string;
}

export interface LaunchConfig {
  id?: string;
  presetName?: string;
  serverPath: string;
  modelPath: string;
  host: string;
  port: number;
  gpuLayers: number;
  ctxSize: number;
  threads: number;
  batchSize: number;
  parallel: number;
  flashAttn: boolean;
  enableMetrics: boolean;
  apiKey?: string;
  extraArgs: string;
  updatedAt?: number;
}

export interface ServerLogEntry {
  id: string;
  timestamp: number;
  stream: 'stdout' | 'stderr' | 'system';
  text: string;
}

export interface ServerStatus {
  state: 'stopped' | 'starting' | 'running' | 'error';
  pid: number | null;
  host: string;
  port: number;
  url: string;
  modelPath: string;
  modelName: string;
  serverPath: string;
  startedAt: number | null;
  error: string | null;
  commandLine: string;
  logs?: ServerLogEntry[];
}

export interface DailyTokenStat {
  inputTokens: number;
  outputTokens: number;
  requests: number;
}

export interface TokenStats {
  daily: Record<string, DailyTokenStat>;
  lastInputSpeed: number;
  lastOutputSpeed: number;
  enabled: boolean;
}

export interface LlamaReleaseAsset {
  name: string;
  size: number;
  downloadUrl: string;
  backend: string;
}

export interface LlamaRelease {
  tagName: string;
  name: string;
  publishedAt: string;
  htmlUrl: string;
  assets: LlamaReleaseAsset[];
}

export interface InstalledEngine {
  name: string;
  backend: string;
  serverPath: string;
  dirPath: string;
  installedAt: number;
}

export interface HardwareInfo {
  cpu: {
    model: string;
    cores: number;
    speedMHz: number;
    arch: string;
    platform: string;
  };
  ram: {
    totalGB: number;
    freeGB: number;
    usedGB: number;
  };
  nvidiaGpus: Array<{
    vendor: string;
    name: string;
    driverVersion: string;
    vramGB: number;
    computeCap: string;
    cudaVersion: string | null;
  }>;
  allAdapters: Array<{
    name: string;
    driverVersion: string;
    vramGB: number;
  }>;
  cuda: {
    available: boolean;
    version: string | null;
  };
  vulkan: {
    available: boolean;
  };
  recommendedBackend: string;
  recommendationReason: string;
}

export interface LanInterface {
  name: string;
  address: string;
  cidr: string;
}

export interface LanInfo {
  primaryIp: string | null;
  interfaces: LanInterface[];
  hostname: string;
}

export interface ElectronApi {
  window: {
    minimize: () => Promise<void>;
    maximize: () => Promise<boolean>;
    close: () => Promise<void>;
    isMaximized: () => Promise<boolean>;
  };
  settings: {
    get: () => Promise<AppSettings>;
    save: (partial: Partial<AppSettings>) => Promise<AppSettings>;
    getDataDir: () => Promise<string>;
    exportBackup: () => Promise<{ saved: boolean; filePath?: string }>;
    importBackup: () => Promise<{ restored: boolean; settings?: AppSettings }>;
    selectFolder: (title?: string) => Promise<string | null>;
    selectFile: (options?: { title?: string; filters?: Array<{ name: string; extensions: string[] }> }) => Promise<string | null>;
    openPath: (targetPath: string) => Promise<boolean>;
    showInFolder: (targetPath: string) => Promise<boolean>;
    openExternal: (url: string) => Promise<boolean>;
  };
  appInfo: {
    get: () => Promise<AppInfo>;
  };
  updater: {
    check: () => Promise<UpdateCheckResult>;
    download: (payload: { id: string; assetName: string; downloadUrl: string }) => Promise<{ destPath: string }>;
    launchNewVersion: (exePath: string) => Promise<boolean>;
    onDownloadProgress: (cb: (progress: DownloadProgress) => void) => () => void;
  };
  monitor: {
    getOnce: () => Promise<SystemMetrics>;
    onUpdate: (cb: (metrics: SystemMetrics) => void) => () => void;
  };
  hardware: {
    probe: () => Promise<HardwareInfo>;
  };
  network: {
    getLanInfo: () => Promise<LanInfo>;
    openFirewallPort: (port: number) => Promise<{ ok: boolean; ruleName: string; port: number }>;
  };
  models: {
    scan: () => Promise<LocalModel[]>;
    importFiles: () => Promise<{ importedCount: number; models: LocalModel[] }>;
    removeImported: (filePath: string) => Promise<boolean>;
    delete: (filePath: string) => Promise<boolean>;
    searchHf: (query: string) => Promise<HfModelItem[]>;
    getHfFiles: (repoId: string) => Promise<HfModelFile[]>;
    downloadHfFile: (payload: { id: string; filename: string; downloadUrl: string; repoId: string }) => Promise<{ destPath: string }>;
    cancelDownload: (id: string) => Promise<boolean>;
    onDownloadProgress: (cb: (progress: DownloadProgress) => void) => () => void;
  };
  presets: {
    list: () => Promise<LaunchConfig[]>;
    save: (preset: LaunchConfig) => Promise<LaunchConfig[]>;
    delete: (id: string) => Promise<LaunchConfig[]>;
  };
  environment: {
    listEngines: () => Promise<InstalledEngine[]>;
    fetchReleases: () => Promise<LlamaRelease[]>;
    downloadRelease: (payload: { id: string; tagName: string; assetName: string; downloadUrl: string }) => Promise<{ serverPath: string; engineName: string }>;
    onDownloadProgress: (cb: (progress: DownloadProgress) => void) => () => void;
  };
  runner: {
    start: (config: LaunchConfig) => Promise<ServerStatus>;
    stop: () => Promise<ServerStatus>;
    status: () => Promise<ServerStatus>;
    clearLogs: () => Promise<boolean>;
    onLog: (cb: (entry: ServerLogEntry) => void) => () => void;
    onStatus: (cb: (status: ServerStatus) => void) => () => void;
  };
  stats: {
    get: () => Promise<TokenStats>;
    setTracking: (enabled: boolean) => Promise<TokenStats>;
    record: (payload: { inputTokens: number; outputTokens: number; inputSpeed?: number; outputSpeed?: number; requests?: number }) => Promise<TokenStats>;
    reset: () => Promise<TokenStats>;
    onUpdate: (cb: (stats: TokenStats) => void) => () => void;
  };
}

declare global {
  interface Window {
    api: ElectronApi;
  }
}
