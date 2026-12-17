import React, { useEffect, useMemo, useState } from 'react';
import {
  Download,
  RefreshCw,
  FolderSearch,
  CheckCircle2,
  ExternalLink,
  Loader2,
  X,
  Boxes,
  Cpu,
  Monitor,
} from 'lucide-react';
import type {
  AppSettings,
  DownloadProgress,
  InstalledEngine,
  LlamaRelease,
  LlamaReleaseAsset,
} from '../types';

interface EnvironmentViewProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
}

type ComputeMode = 'gpu' | 'cpu';

function formatMB(bytes: number) {
  return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
}

function isGpuAsset(asset: LlamaReleaseAsset) {
  return ['CUDA', 'Vulkan', 'ROCm', 'SYCL', 'OpenCL'].includes(asset.backend);
}

function isArmAsset(name: string) {
  return /arm64|aarch64|adreno/i.test(name);
}

function getAssetFriendlyLabel(asset: LlamaReleaseAsset) {
  const n = asset.name.toLowerCase();
  const cudaMatch = n.match(/cuda-(\d+(?:\.\d+)?)/);
  if (cudaMatch) return `NVIDIA CUDA ${cudaMatch[1]}`;
  if (asset.backend === 'Vulkan') return 'Vulkan 通用 GPU 加速';
  if (asset.backend === 'ROCm') return 'AMD ROCm GPU 加速';
  if (asset.backend === 'SYCL') return 'Intel SYCL GPU 加速';
  if (asset.backend === 'OpenCL') return 'OpenCL GPU 加速';
  if (n.includes('openvino')) return 'Intel OpenVINO';
  return '標準 CPU 運算';
}

function gpuPriority(backend: string) {
  switch (backend) {
    case 'CUDA':
      return 0;
    case 'Vulkan':
      return 1;
    case 'ROCm':
      return 2;
    case 'SYCL':
      return 3;
    case 'OpenCL':
      return 4;
    default:
      return 9;
  }
}

export const EnvironmentView: React.FC<EnvironmentViewProps> = ({ settings, onUpdateSettings }) => {
  const [engines, setEngines] = useState<InstalledEngine[]>([]);
  const [releases, setReleases] = useState<LlamaRelease[]>([]);
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [computeMode, setComputeMode] = useState<ComputeMode>('gpu');
  const [x64Only, setX64Only] = useState<boolean>(true);
  const [loadingReleases, setLoadingReleases] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloads, setDownloads] = useState<Record<string, DownloadProgress>>({});

  const refreshEngines = async () => {
    const list = await window.api.environment.listEngines();
    setEngines(list);
  };

  const fetchReleases = async () => {
    setLoadingReleases(true);
    setError(null);
    try {
      const list = await window.api.environment.fetchReleases();
      setReleases(list);
      if (list.length > 0) {
        setSelectedTag((prev) => (prev && list.some((r) => r.tagName === prev) ? prev : list[0].tagName));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '無法連線至 GitHub Releases');
    } finally {
      setLoadingReleases(false);
    }
  };

  useEffect(() => {
    refreshEngines();
    fetchReleases();
    const unsub = window.api.environment.onDownloadProgress((p) => {
      setDownloads((prev) => ({ ...prev, [p.id]: p }));
      if (p.status === 'completed') {
        refreshEngines();
        if (p.serverPath) {
          onUpdateSettings({
            llamaServerPath: p.serverPath,
            activeEngineName: p.engineName || '',
          });
        }
      }
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedRelease = useMemo(
    () => releases.find((r) => r.tagName === selectedTag) || releases[0] || null,
    [releases, selectedTag]
  );

  const filteredAssets = useMemo(() => {
    if (!selectedRelease) return [];
    return selectedRelease.assets
      .filter((a) => (computeMode === 'gpu' ? isGpuAsset(a) : !isGpuAsset(a)))
      .filter((a) => (!x64Only ? true : !isArmAsset(a.name)))
      .sort((a, b) => {
        if (computeMode === 'gpu') {
          const pDiff = gpuPriority(a.backend) - gpuPriority(b.backend);
          if (pDiff !== 0) return pDiff;
        }
        return a.name.localeCompare(b.name);
      });
  }, [selectedRelease, computeMode, x64Only]);

  const gpuCount = useMemo(() => {
    if (!selectedRelease) return 0;
    return selectedRelease.assets.filter((a) => isGpuAsset(a) && (!x64Only || !isArmAsset(a.name))).length;
  }, [selectedRelease, x64Only]);

  const cpuCount = useMemo(() => {
    if (!selectedRelease) return 0;
    return selectedRelease.assets.filter((a) => !isGpuAsset(a) && (!x64Only || !isArmAsset(a.name))).length;
  }, [selectedRelease, x64Only]);

  const handleBrowseExe = async () => {
    const file = await window.api.settings.selectFile({
      title: '選擇 llama-server.exe',
      filters: [{ name: 'Executable', extensions: ['exe'] }],
    });
    if (file) {
      await onUpdateSettings({ llamaServerPath: file, activeEngineName: '自訂執行檔' });
    }
  };

  const handleDownloadAsset = async (release: LlamaRelease, asset: LlamaReleaseAsset) => {
    const id = `${release.tagName}/${asset.name}`;
    setDownloads((prev) => ({
      ...prev,
      [id]: { id, status: 'downloading', percent: 0, assetName: asset.name, tagName: release.tagName },
    }));
    try {
      await window.api.environment.downloadRelease({
        id,
        tagName: release.tagName,
        assetName: asset.name,
        downloadUrl: asset.downloadUrl,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '下載失敗');
    }
  };

  const backendColor = (backend: string) => {
    switch (backend) {
      case 'CUDA':
        return 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300';
      case 'Vulkan':
        return 'bg-sky-500/15 border-sky-500/30 text-sky-300';
      case 'ROCm':
        return 'bg-rose-500/15 border-rose-500/30 text-rose-300';
      case 'SYCL':
        return 'bg-indigo-500/15 border-indigo-500/30 text-indigo-300';
      default:
        return 'bg-[#252b36] border-[#343c4d] text-[#cfd6e2]';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.18em] text-emerald-500 uppercase">
            LLAMADECK · ENGINE ENVIRONMENT
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">環境管理</h1>
          <p className="text-sm text-[#8b95a5] mt-1">
            管理本機 llama.cpp 引擎執行檔，或直接從 GitHub 官方 Releases 選擇版本與硬體模式一鍵安裝。
          </p>
        </div>

        <button
          onClick={handleBrowseExe}
          className="px-4 py-2 rounded-xl bg-[#191d24] border border-[#262b36] hover:border-[#374151] text-xs font-medium text-[#d1d5db] flex items-center gap-2 cursor-pointer"
        >
          <FolderSearch className="w-4 h-4 text-emerald-400" />
          手動指定 llama-server.exe
        </button>
      </div>

      {/* Active engine card */}
      <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5">
        <div className="text-xs text-[#8b95a5]">目前使用中的推論引擎</div>
        <div className="mt-1.5 flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">
              {settings.llamaServerPath ? settings.activeEngineName || '已設定 llama-server.exe' : '尚未設定'}
            </div>
            <div className="text-xs font-mono text-[#7c8596] mt-0.5 truncate">
              {settings.llamaServerPath || '請從下方選擇版本與 GPU/CPU 模式下載，或點擊右上角手動指定。'}
            </div>
          </div>
          {settings.llamaServerPath && (
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs font-medium flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              就緒
            </span>
          )}
        </div>
      </div>

      {/* Installed engines */}
      <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <Boxes className="w-4 h-4 text-emerald-400" />
            已安裝的本機引擎 ({engines.length})
          </h2>
          <button
            onClick={refreshEngines}
            className="text-xs text-[#8b95a5] hover:text-white flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            重新整理
          </button>
        </div>

        {engines.length === 0 ? (
          <div className="text-xs text-[#6e7787] py-3">
            引擎目錄 ({settings.enginesDir}) 尚無透過啟動器下載的版本。
          </div>
        ) : (
          <div className="space-y-2">
            {engines.map((eng) => {
              const isActive = settings.llamaServerPath === eng.serverPath;
              return (
                <div
                  key={eng.serverPath}
                  className="bg-[#13171e] border border-[#242a36] rounded-xl p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-white truncate">{eng.name}</span>
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-mono ${backendColor(eng.backend)}`}>
                        {eng.backend}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#6e7787] mt-0.5 truncate">{eng.serverPath}</div>
                  </div>

                  {isActive ? (
                    <span className="text-xs text-emerald-400 font-medium shrink-0">使用中</span>
                  ) : (
                    <button
                      onClick={() =>
                        onUpdateSettings({ llamaServerPath: eng.serverPath, activeEngineName: eng.name })
                      }
                      className="px-3 py-1.5 rounded-lg bg-[#232834] hover:bg-emerald-500/20 hover:text-emerald-400 text-xs text-[#d1d5db] transition-colors shrink-0 cursor-pointer"
                    >
                      切換使用
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* GitHub Releases — Step 1 Version -> Step 2 GPU / CPU */}
      <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-white">GitHub 官方 llama.cpp 安裝精靈</h2>
            <p className="text-xs text-[#7c8596] mt-0.5">
              步驟 1 選擇版本 → 步驟 2 選擇 GPU 加速或 CPU 運算 → 一鍵下載安裝
            </p>
          </div>
          <button
            onClick={fetchReleases}
            disabled={loadingReleases}
            className="px-3 py-1.5 rounded-lg bg-[#232834] text-xs text-[#d1d5db] hover:bg-[#2d3444] flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingReleases ? 'animate-spin' : ''}`} />
            重新載入
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {loadingReleases ? (
          <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#8b95a5]">
            <Loader2 className="w-4 h-4 animate-spin" />
            正在從 GitHub 取得最新版本...
          </div>
        ) : selectedRelease ? (
          <div className="space-y-5">
            {/* Step 1: Select Version */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[#cfd6e2] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-[11px] font-bold flex items-center justify-center">
                    1
                  </span>
                  選擇 llama.cpp 版本
                </label>
                <button
                  onClick={() => window.api.settings.openExternal(selectedRelease.htmlUrl)}
                  className="text-xs text-[#8b95a5] hover:text-sky-400 flex items-center gap-1 cursor-pointer"
                >
                  查看 Release Notes
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>

              <select
                value={selectedRelease.tagName}
                onChange={(e) => setSelectedTag(e.target.value)}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3.5 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500"
              >
                {releases.map((rel, idx) => (
                  <option key={rel.tagName} value={rel.tagName}>
                    {rel.tagName}
                    {idx === 0 ? '（最新版本）' : ''} — {new Date(rel.publishedAt).toLocaleDateString('zh-TW')}
                  </option>
                ))}
              </select>
            </div>

            {/* Step 2: Select GPU or CPU */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-semibold text-[#cfd6e2] flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 text-[11px] font-bold flex items-center justify-center">
                    2
                  </span>
                  選擇運算模式（GPU / CPU）
                </span>

                <label className="flex items-center gap-2 text-xs text-[#8b95a5] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={x64Only}
                    onChange={(e) => setX64Only(e.target.checked)}
                    className="w-3.5 h-3.5 rounded"
                  />
                  <span>僅顯示 Windows x64（隱藏 ARM64）</span>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setComputeMode('gpu')}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    computeMode === 'gpu'
                      ? 'bg-emerald-500/12 border-emerald-500/45 shadow-sm'
                      : 'bg-[#13171e] border-[#242a36] hover:border-[#343c4d]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      computeMode === 'gpu' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-[#222733] text-[#8b95a5]'
                    }`}
                  >
                    <Monitor className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      GPU 加速
                      <span className="text-[11px] font-mono text-emerald-400">({gpuCount})</span>
                    </div>
                    <div className="text-[11px] text-[#8b95a5] mt-0.5">
                      NVIDIA CUDA / Vulkan / ROCm / SYCL，推論速度最快
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setComputeMode('cpu')}
                  className={`p-4 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    computeMode === 'cpu'
                      ? 'bg-emerald-500/12 border-emerald-500/45 shadow-sm'
                      : 'bg-[#13171e] border-[#242a36] hover:border-[#343c4d]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      computeMode === 'cpu' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-[#222733] text-[#8b95a5]'
                    }`}
                  >
                    <Cpu className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white flex items-center gap-2">
                      CPU 運算
                      <span className="text-[11px] font-mono text-emerald-400">({cpuCount})</span>
                    </div>
                    <div className="text-[11px] text-[#8b95a5] mt-0.5">
                      純處理器 / OpenVINO，適合無獨立顯卡環境
                    </div>
                  </div>
                </button>
              </div>
            </div>

            {/* Filtered Downloadable Builds */}
            <div className="space-y-2.5 pt-1 border-t border-[#242a36]">
              <div className="text-xs text-[#8b95a5]">
                可用安裝包（{selectedRelease.tagName} · {computeMode === 'gpu' ? 'GPU 加速' : 'CPU 運算'}）
              </div>

              {filteredAssets.length === 0 ? (
                <div className="bg-[#13171e] border border-[#242a36] rounded-xl p-6 text-center text-xs text-[#6e7787]">
                  此版本在此分類下沒有符合條件的安裝包，可嘗試取消勾選「僅顯示 Windows x64」或切換版本。
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {filteredAssets.map((asset) => {
                    const dlId = `${selectedRelease.tagName}/${asset.name}`;
                    const dl = downloads[dlId];
                    const isBusy = dl?.status === 'downloading' || dl?.status === 'extracting';

                    return (
                      <div
                        key={asset.name}
                        className="bg-[#13171e] border border-[#242a36] hover:border-[#343c4d] rounded-xl p-3.5 flex flex-col gap-2 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded border text-[10px] font-mono shrink-0 ${backendColor(
                                  asset.backend
                                )}`}
                              >
                                {asset.backend}
                              </span>
                              <span className="text-xs font-semibold text-white truncate">
                                {getAssetFriendlyLabel(asset)}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-[#7c8596] mt-1 truncate" title={asset.name}>
                              {asset.name} · {formatMB(asset.size)}
                            </div>
                          </div>

                          {isBusy ? (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-xs font-mono text-emerald-400">
                                {dl.status === 'extracting' ? '解壓中...' : `${dl.percent ?? 0}%`}
                              </span>
                              {dl.status === 'downloading' && (
                                <button
                                  onClick={() => window.api.models.cancelDownload(dlId)}
                                  className="text-red-400 hover:text-red-300 cursor-pointer"
                                  title="取消下載"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          ) : dl?.status === 'completed' ? (
                            <span className="text-xs text-emerald-400 font-medium shrink-0">已安裝</span>
                          ) : (
                            <button
                              onClick={() => handleDownloadAsset(selectedRelease, asset)}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              安裝
                            </button>
                          )}
                        </div>

                        {isBusy && (
                          <div className="w-full h-1.5 bg-[#252b36] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 transition-all duration-200"
                              style={{ width: `${dl.percent ?? 0}%` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
