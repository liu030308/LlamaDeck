import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Square,
  Save,
  Trash2,
  FolderSearch,
  Terminal,
  Copy,
  Check,
  Eraser,
  AlertCircle,
  Wifi,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import type {
  AppSettings,
  LanInfo,
  LaunchConfig,
  LocalModel,
  NavTab,
  ServerLogEntry,
  ServerStatus,
} from '../types';

interface RunViewProps {
  settings: AppSettings;
  localModels: LocalModel[];
  serverStatus: ServerStatus;
  logs: ServerLogEntry[];
  lanInfo: LanInfo;
  onRefreshLan: () => void;
  config: LaunchConfig;
  onConfigChange: (next: LaunchConfig) => void;
  onClearLogs: () => void;
  onNavigate: (tab: NavTab) => void;
}

const CTX_OPTIONS = [2048, 4096, 8192, 16384, 32768, 65536];

export const RunView: React.FC<RunViewProps> = ({
  settings,
  localModels,
  serverStatus,
  logs,
  lanInfo,
  onRefreshLan,
  config,
  onConfigChange,
  onClearLogs,
  onNavigate,
}) => {
  const [presets, setPresets] = useState<LaunchConfig[]>([]);
  const [presetName, setPresetName] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedLanIp, setSelectedLanIp] = useState<string>('');
  const [firewallMsg, setFirewallMsg] = useState<string | null>(null);
  const [firewallBusy, setFirewallBusy] = useState(false);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  const isRunning = serverStatus.state === 'running';
  const isStarting = serverStatus.state === 'starting';
  const isLanEnabled = config.host === '0.0.0.0' || (config.host !== '127.0.0.1' && config.host !== 'localhost' && config.host.trim() !== '');
  const activeLanIp = selectedLanIp || lanInfo.primaryIp || '';

  useEffect(() => {
    window.api.presets.list().then(setPresets);
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  const update = <K extends keyof LaunchConfig>(key: K, val: LaunchConfig[K]) => {
    onConfigChange({ ...config, [key]: val });
  };

  const handleBrowseModel = async () => {
    const file = await window.api.settings.selectFile({
      title: '選擇 GGUF 模型檔案',
      filters: [{ name: 'GGUF Models', extensions: ['gguf'] }],
    });
    if (file) update('modelPath', file);
  };

  const handleStart = async () => {
    setActionError(null);
    setBusy(true);
    try {
      await window.api.runner.start({
        ...config,
        serverPath: config.serverPath || settings.llamaServerPath,
      });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleStop = async () => {
    setBusy(true);
    try {
      await window.api.runner.stop();
    } finally {
      setBusy(false);
    }
  };

  const handleSavePreset = async () => {
    const name = presetName.trim() || `預設 ${presets.length + 1}`;
    const updated = await window.api.presets.save({ ...config, presetName: name });
    setPresets(updated);
    setPresetName('');
  };

  const handleDeletePreset = async (id: string) => {
    const updated = await window.api.presets.delete(id);
    setPresets(updated);
  };

  const copyText = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleToggleLan = (enabled: boolean) => {
    update('host', enabled ? '0.0.0.0' : '127.0.0.1');
    if (enabled) onRefreshLan();
  };

  const handleOpenFirewall = async () => {
    setFirewallBusy(true);
    setFirewallMsg(null);
    try {
      const res = await window.api.network.openFirewallPort(config.port);
      setFirewallMsg(`已放行 Windows 防火牆 TCP ${res.port}`);
    } catch (err: unknown) {
      setFirewallMsg(err instanceof Error ? err.message : '防火牆設定失敗');
    } finally {
      setFirewallBusy(false);
    }
  };

  const effectiveServerPath = config.serverPath || settings.llamaServerPath;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.18em] text-emerald-500 uppercase">
            LLAMADECK · LAUNCHER
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">運行控制</h1>
          <p className="text-sm text-[#8b95a5] mt-1">
            配置 llama-server 啟動參數、管理多組預設並即時檢視伺服器輸出日誌。
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {isRunning || isStarting ? (
            <button
              onClick={handleStop}
              disabled={busy}
              className="px-5 py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              停止服務
            </button>
          ) : (
            <button
              onClick={handleStart}
              disabled={busy || !effectiveServerPath || !config.modelPath}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 text-[#0c1117] hover:bg-emerald-400 disabled:opacity-40 font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              啟動 llama-server
            </button>
          )}
        </div>
      </div>

      {/* Warning if missing engine */}
      {!effectiveServerPath && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-amber-200 text-xs">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>尚未設定 llama-server.exe 路徑。請先前往「環境」頁面一鍵下載或指定現有執行檔。</span>
          </div>
          <button
            onClick={() => onNavigate('environment')}
            className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 text-xs font-medium hover:bg-amber-500/30 shrink-0 cursor-pointer"
          >
            前往環境設定
          </button>
        </div>
      )}

      {(actionError || serverStatus.error) && (
        <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-xs text-red-300">
          {actionError || serverStatus.error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Parameters */}
        <div className="lg:col-span-2 bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold text-white">啟動參數設定</h2>

          {/* Model picker */}
          <div className="space-y-1.5">
            <label className="text-xs text-[#8b95a5]">GGUF 模型檔案</label>
            <div className="flex gap-2">
              <select
                value={localModels.some((m) => m.path === config.modelPath) ? config.modelPath : ''}
                onChange={(e) => {
                  if (e.target.value) update('modelPath', e.target.value);
                }}
                className="flex-1 bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="">-- 從本地模型庫選擇 --</option>
                {localModels.map((m) => (
                  <option key={m.id} value={m.path}>
                    {m.name} ({m.quantization} · {m.sizeGB} GB)
                  </option>
                ))}
              </select>
              <button
                onClick={handleBrowseModel}
                className="px-3.5 py-2 rounded-xl bg-[#222733] text-[#d1d5db] hover:bg-[#2c3342] text-xs flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <FolderSearch className="w-4 h-4" />
                瀏覽檔案
              </button>
            </div>
            {config.modelPath && (
              <div className="text-[11px] font-mono text-[#6e7787] truncate">{config.modelPath}</div>
            )}
          </div>

          {/* LAN Access Toggle Banner */}
          <div className="bg-[#13171e] border border-[#252c39] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center ${
                  isLanEnabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-[#222733] text-[#7c8596]'
                }`}
              >
                <Wifi className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white flex items-center gap-2">
                  <span>允許區域網連線 (LAN)</span>
                  {isLanEnabled && (
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono">
                      0.0.0.0
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#7c8596] mt-0.5">
                  {isLanEnabled
                    ? `同區網其他電腦 / 手機可透過 ${activeLanIp ? `http://${activeLanIp}:${config.port}/v1` : '本機區網 IP'} 連線`
                    : '目前僅限本機 (127.0.0.1) 存取；開啟後將監聽 0.0.0.0 供區網共用'}
                </div>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={isLanEnabled}
              onClick={() => handleToggleLan(!isLanEnabled)}
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                isLanEnabled ? 'bg-emerald-500' : 'bg-[#2c3342]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  isLanEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Host / Port / Context / Batch */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-xs text-[#8b95a5] block mb-1">Host</label>
              <input
                type="text"
                value={config.host}
                onChange={(e) => update('host', e.target.value)}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs text-[#8b95a5] block mb-1">Port</label>
              <input
                type="number"
                value={config.port}
                onChange={(e) => update('port', Number(e.target.value) || 8080)}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs text-[#8b95a5] block mb-1">Context (-c)</label>
              <select
                value={config.ctxSize}
                onChange={(e) => update('ctxSize', Number(e.target.value))}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              >
                {CTX_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c.toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs text-[#8b95a5] block mb-1">Batch (-b)</label>
              <input
                type="number"
                value={config.batchSize}
                onChange={(e) => update('batchSize', Number(e.target.value) || 512)}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* GPU Layers slider + Threads / Parallel */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center pt-1">
            <div className="sm:col-span-1">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-[#8b95a5]">GPU Layers (-ngl)</span>
                <span className="font-mono text-emerald-400">
                  {config.gpuLayers >= 99 ? '全部 (99)' : config.gpuLayers}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={99}
                value={config.gpuLayers}
                onChange={(e) => update('gpuLayers', Number(e.target.value))}
                className="w-full cursor-pointer"
              />
            </div>

            <div>
              <label className="text-xs text-[#8b95a5] block mb-1">CPU 執行緒 (-t，0=自動)</label>
              <input
                type="number"
                min={0}
                max={128}
                value={config.threads}
                onChange={(e) => update('threads', Math.max(0, Number(e.target.value) || 0))}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs text-[#8b95a5] block mb-1">並發槽數 (-np)</label>
              <input
                type="number"
                min={1}
                max={16}
                value={config.parallel}
                onChange={(e) => update('parallel', Math.max(1, Number(e.target.value) || 1))}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          {/* Checkboxes + Extra Args */}
          <div className="flex flex-wrap items-center gap-6 pt-1">
            <label className="flex items-center gap-2 text-xs text-[#d1d5db] cursor-pointer">
              <input
                type="checkbox"
                checked={config.flashAttn}
                onChange={(e) => update('flashAttn', e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span>啟用 Flash Attention (-fa)</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-[#d1d5db] cursor-pointer">
              <input
                type="checkbox"
                checked={config.enableMetrics}
                onChange={(e) => update('enableMetrics', e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span>啟用 Prometheus 指標 (--metrics，供監測頁統計 Token)</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-[#8b95a5] block mb-1">API Key (--api-key，區網選填保護)</label>
              <input
                type="text"
                value={config.apiKey || ''}
                onChange={(e) => update('apiKey', e.target.value)}
                placeholder="留空代表不驗證 API Key"
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-[#5c6575] focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs text-[#8b95a5] block mb-1">額外 CLI 參數（選填）</label>
              <input
                type="text"
                value={config.extraArgs}
                onChange={(e) => update('extraArgs', e.target.value)}
                placeholder="例如：--cache-type-k q8_0 --jinja"
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-[#5c6575] focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* Right: Presets + Endpoint */}
        <div className="space-y-4">
          <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">API 連線資訊</span>
              <span
                className={`text-[11px] px-2 py-0.5 rounded-full ${
                  isRunning
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : isStarting
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-[#232834] text-[#8b95a5]'
                }`}
              >
                {isRunning ? '已就緒' : isStarting ? '載入中...' : '未運行'}
              </span>
            </div>

            {/* Local URL */}
            <div className="space-y-1">
              <div className="text-[11px] text-[#7c8596]">本機端點</div>
              <div className="bg-[#12151b] border border-[#242a36] rounded-xl p-2.5 flex items-center justify-between gap-2">
                <code className="text-xs text-sky-400 truncate">
                  http://127.0.0.1:{config.port}/v1
                </code>
                <button
                  onClick={() => copyText('local', `http://127.0.0.1:${config.port}/v1`)}
                  className="p-1 text-[#8b95a5] hover:text-white cursor-pointer shrink-0"
                  title="複製本機端點"
                >
                  {copiedKey === 'local' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {/* LAN URL */}
            {isLanEnabled && (
              <div className="space-y-2 pt-1 border-t border-[#242a36]">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-emerald-400 font-medium flex items-center gap-1">
                    <Wifi className="w-3 h-3" />
                    區域網端點 (LAN)
                  </span>
                  <button
                    onClick={onRefreshLan}
                    className="text-[11px] text-[#7c8596] hover:text-white flex items-center gap-1 cursor-pointer"
                    title="重新偵測區網 IP"
                  >
                    <RefreshCw className="w-3 h-3" />
                    更新 IP
                  </button>
                </div>

                {lanInfo.interfaces.length > 1 && (
                  <select
                    value={activeLanIp}
                    onChange={(e) => setSelectedLanIp(e.target.value)}
                    className="w-full bg-[#12151b] border border-[#282e3b] rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-[#d1d5db] focus:outline-none focus:border-emerald-500"
                  >
                    {lanInfo.interfaces.map((iface) => (
                      <option key={`${iface.name}-${iface.address}`} value={iface.address}>
                        {iface.address} ({iface.name})
                      </option>
                    ))}
                  </select>
                )}

                <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-2.5 flex items-center justify-between gap-2">
                  <code className="text-xs text-emerald-300 truncate">
                    {activeLanIp ? `http://${activeLanIp}:${config.port}/v1` : '未偵測到區網 IP'}
                  </code>
                  {activeLanIp && (
                    <button
                      onClick={() => copyText('lan', `http://${activeLanIp}:${config.port}/v1`)}
                      className="p-1 text-emerald-300 hover:text-white cursor-pointer shrink-0"
                      title="複製區域網端點"
                    >
                      {copiedKey === 'lan' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>

                <button
                  onClick={handleOpenFirewall}
                  disabled={firewallBusy}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#222733] hover:bg-[#2c3342] text-[11px] text-[#cfd6e2] flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  {firewallBusy ? '等待系統管理員授權...' : `一鍵放行防火牆埠口 (${config.port})`}
                </button>
                {firewallMsg && (
                  <div className="text-[11px] text-emerald-400 text-center">{firewallMsg}</div>
                )}
              </div>
            )}
          </div>

          <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 space-y-3">
            <div className="text-xs font-semibold text-white">啟動預設組</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="輸入預設名稱..."
                className="flex-1 bg-[#12151b] border border-[#282e3b] rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-[#5c6575] focus:outline-none focus:border-emerald-500"
              />
              <button
                onClick={handleSavePreset}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 text-xs font-medium flex items-center gap-1 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                儲存
              </button>
            </div>

            <div className="space-y-1.5 max-h-44 overflow-y-auto custom-scroll">
              {presets.length === 0 ? (
                <div className="text-[11px] text-[#6e7787] py-3 text-center">尚無儲存的預設</div>
              ) : (
                presets.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 bg-[#13171e] border border-[#242a36] rounded-xl px-3 py-2"
                  >
                    <button
                      onClick={() => onConfigChange({ ...p })}
                      className="text-left min-w-0 flex-1 cursor-pointer"
                    >
                      <div className="text-xs font-medium text-white truncate">{p.presetName}</div>
                      <div className="text-[10px] text-[#7c8596] font-mono">
                        ngl={p.gpuLayers} · c={p.ctxSize} · :{p.port}
                      </div>
                    </button>
                    <button
                      onClick={() => p.id && handleDeletePreset(p.id)}
                      className="text-[#6e7787] hover:text-red-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Live Console Log */}
      <div className="bg-[#13171e] border border-[#262b36] rounded-2xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[#191d24] border-b border-[#242a36] flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#cfd6e2]">
            <Terminal className="w-4 h-4 text-emerald-400" />
            <span>即時終端輸出 ({logs.length})</span>
          </div>
          <button
            onClick={onClearLogs}
            className="px-2.5 py-1 rounded-lg text-xs text-[#8b95a5] hover:text-white hover:bg-[#232834] flex items-center gap-1 cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
            清除
          </button>
        </div>

        <div className="h-60 overflow-y-auto custom-scroll p-3.5 font-mono text-[11px] leading-relaxed space-y-0.5">
          {logs.length === 0 ? (
            <div className="text-[#5c6575]">等待啟動 llama-server...</div>
          ) : (
            logs.map((entry) => (
              <div
                key={entry.id}
                className={
                  entry.stream === 'system'
                    ? 'text-emerald-400'
                    : entry.stream === 'stderr'
                    ? 'text-[#cfd6e2]'
                    : 'text-[#9aa3b2]'
                }
              >
                {entry.text}
              </div>
            ))
          )}
          <div ref={logEndRef} />
        </div>
      </div>
    </div>
  );
};
