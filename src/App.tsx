import React, { useCallback, useEffect, useState } from 'react';
import { TitleBar } from './components/TitleBar';
import { Sidebar } from './components/Sidebar';
import { MonitorView } from './views/MonitorView';
import { HomeView } from './views/HomeView';
import { ModelsView } from './views/ModelsView';
import { RunView } from './views/RunView';
import { EnvironmentView } from './views/EnvironmentView';
import { HardwareView } from './views/HardwareView';
import { SettingsView } from './views/SettingsView';
import type {
  AppInfo,
  AppSettings,
  LanInfo,
  LaunchConfig,
  LocalModel,
  NavTab,
  ServerLogEntry,
  ServerStatus,
  SystemMetrics,
  TokenStats,
  UpdateCheckResult,
} from './types';

const MAX_HISTORY = 40;

const INITIAL_SETTINGS: AppSettings = {
  modelsDir: '',
  enginesDir: '',
  llamaServerPath: '',
  activeEngineName: '',
  defaultHost: '127.0.0.1',
  defaultPort: 8080,
  hfEndpoint: 'https://huggingface.co',
  tokenTrackingEnabled: true,
  autoScanModels: true,
};

const INITIAL_SERVER_STATUS: ServerStatus = {
  state: 'stopped',
  pid: null,
  host: '127.0.0.1',
  port: 8080,
  url: '',
  modelPath: '',
  modelName: '',
  serverPath: '',
  startedAt: null,
  error: null,
  commandLine: '',
};

const INITIAL_TOKEN_STATS: TokenStats = {
  daily: {},
  lastInputSpeed: 0,
  lastOutputSpeed: 0,
  enabled: true,
};

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('monitor');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);
  const [localModels, setLocalModels] = useState<LocalModel[]>([]);
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);
  const [history, setHistory] = useState<{ gpu: number[]; ram: number[]; cpu: number[] }>({
    gpu: Array(MAX_HISTORY).fill(0),
    ram: Array(MAX_HISTORY).fill(0),
    cpu: Array(MAX_HISTORY).fill(0),
  });
  const [serverStatus, setServerStatus] = useState<ServerStatus>(INITIAL_SERVER_STATUS);
  const [logs, setLogs] = useState<ServerLogEntry[]>([]);
  const [tokenStats, setTokenStats] = useState<TokenStats>(INITIAL_TOKEN_STATS);
  const [lanInfo, setLanInfo] = useState<LanInfo>({ primaryIp: null, interfaces: [], hostname: '' });
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);

  const [launchConfig, setLaunchConfig] = useState<LaunchConfig>({
    serverPath: '',
    modelPath: '',
    host: '127.0.0.1',
    port: 8080,
    gpuLayers: 99,
    ctxSize: 4096,
    threads: 0,
    batchSize: 512,
    parallel: 1,
    flashAttn: true,
    enableMetrics: true,
    apiKey: '',
    extraArgs: '',
  });

  const refreshModels = useCallback(async () => {
    if (!window.api) return;
    const list = await window.api.models.scan();
    setLocalModels(list);
  }, []);

  const updateSettings = useCallback(
    async (partial: Partial<AppSettings>) => {
      if (!window.api) return;
      const next = await window.api.settings.save(partial);
      setSettings(next);
      setLaunchConfig((prev) => ({
        ...prev,
        serverPath: next.llamaServerPath || prev.serverPath,
      }));
      if (partial.modelsDir !== undefined) {
        await refreshModels();
      }
    },
    [refreshModels]
  );

  useEffect(() => {
    if (!window.api) return;

    // Initial hydration
    window.api.settings.get().then((s) => {
      setSettings(s);
      setLaunchConfig((prev) => ({
        ...prev,
        serverPath: s.llamaServerPath || '',
        host: s.defaultHost || '127.0.0.1',
        port: s.defaultPort || 8080,
      }));
      if (s.autoCheckUpdates !== false && window.api.updater) {
        window.api.updater.check().then(setUpdateResult).catch(() => {});
      }
    });
    window.api.appInfo?.get().then(setAppInfo);
    refreshModels();
    window.api.stats.get().then(setTokenStats);
    window.api.runner.status().then((st) => {
      setServerStatus(st);
      if (st.logs) setLogs(st.logs);
    });
    window.api.monitor.getOnce().then((m) => {
      setMetrics(m);
    });
    window.api.network?.getLanInfo().then(setLanInfo);

    // Live subscriptions
    const unsubMetrics = window.api.monitor.onUpdate((m) => {
      setMetrics(m);
      setHistory((prev) => ({
        gpu: [...prev.gpu.slice(1), m.gpu.utilization],
        ram: [...prev.ram.slice(1), m.ram.percent],
        cpu: [...prev.cpu.slice(1), m.cpu.percent],
      }));
    });

    const unsubLog = window.api.runner.onLog((entry) => {
      setLogs((prev) => [...prev.slice(-499), entry]);
    });

    const unsubStatus = window.api.runner.onStatus((st) => {
      setServerStatus(st);
    });

    const unsubStats = window.api.stats.onUpdate((st) => {
      setTokenStats(st);
    });

    return () => {
      unsubMetrics();
      unsubLog();
      unsubStatus();
      unsubStats();
    };
  }, [refreshModels]);

  const handleSelectModelToRun = (modelPath: string) => {
    setLaunchConfig((prev) => ({ ...prev, modelPath }));
    setActiveTab('run');
  };

  const handleToggleTracking = async (enabled: boolean) => {
    const updated = await window.api.stats.setTracking(enabled);
    setTokenStats(updated);
  };

  const handleResetTokenStats = async () => {
    const updated = await window.api.stats.reset();
    setTokenStats(updated);
  };

  const handleClearLogs = async () => {
    await window.api.runner.clearLogs();
    setLogs([]);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#111318] text-[#e5e7eb] overflow-hidden">
      <TitleBar />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          serverStatus={serverStatus}
          hasUpdate={updateResult?.status === 'update-available'}
        />

        <main className="flex-1 min-w-0 overflow-y-auto custom-scroll p-6 lg:p-8">
          <div className={`mx-auto max-w-[1360px] ${activeTab === 'home' ? 'h-full' : ''}`}>
            {activeTab === 'home' && (
              <HomeView
                serverStatus={serverStatus}
                metrics={metrics}
                lanInfo={lanInfo}
                apiKey={launchConfig.apiKey || ''}
                localModelCount={localModels.length}
                hasEngine={Boolean(settings.llamaServerPath)}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'models' && (
              <ModelsView
                settings={settings}
                localModels={localModels}
                onRefreshModels={refreshModels}
                onSelectModelToRun={handleSelectModelToRun}
                onChangeModelsDir={(dir) => updateSettings({ modelsDir: dir })}
              />
            )}

            {activeTab === 'run' && (
              <RunView
                settings={settings}
                localModels={localModels}
                serverStatus={serverStatus}
                logs={logs}
                lanInfo={lanInfo}
                onRefreshLan={() => window.api.network?.getLanInfo().then(setLanInfo)}
                config={launchConfig}
                onConfigChange={setLaunchConfig}
                onClearLogs={handleClearLogs}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'monitor' && (
              <MonitorView
                metrics={metrics}
                history={history}
                tokenStats={tokenStats}
                serverStatus={serverStatus}
                onToggleTracking={handleToggleTracking}
              />
            )}

            {activeTab === 'environment' && (
              <EnvironmentView settings={settings} onUpdateSettings={updateSettings} />
            )}

            {activeTab === 'hardware' && <HardwareView onNavigate={setActiveTab} />}

            {activeTab === 'settings' && (
              <SettingsView
                settings={settings}
                appInfo={appInfo}
                updateResult={updateResult}
                onUpdateResult={setUpdateResult}
                onUpdateSettings={updateSettings}
                onResetTokenStats={handleResetTokenStats}
                onReloadAfterRestore={async () => {
                  const s = await window.api.settings.get();
                  setSettings(s);
                  await refreshModels();
                  const st = await window.api.stats.get();
                  setTokenStats(st);
                }}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default App;
