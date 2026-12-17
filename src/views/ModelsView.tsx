import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  RefreshCw,
  Play,
  Trash2,
  Search,
  Download,
  X,
  HardDrive,
  Globe,
  FileBox,
  Loader2,
  FolderPlus,
  Unlink,
} from 'lucide-react';
import type {
  AppSettings,
  DownloadProgress,
  HfModelFile,
  HfModelItem,
  LocalModel,
} from '../types';

interface ModelsViewProps {
  settings: AppSettings;
  localModels: LocalModel[];
  onRefreshModels: () => Promise<void>;
  onSelectModelToRun: (modelPath: string) => void;
  onChangeModelsDir: (dir: string) => Promise<void>;
}

function formatBytes(bytes: number) {
  if (!bytes) return '0 B';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024).toFixed(0)} KB`;
}

const QUICK_SEARCHES = ['Qwen2.5', 'Llama-3.2', 'Gemma-3', 'DeepSeek-R1', 'Phi-4'];

export const ModelsView: React.FC<ModelsViewProps> = ({
  settings,
  localModels,
  onRefreshModels,
  onSelectModelToRun,
  onChangeModelsDir,
}) => {
  const [tab, setTab] = useState<'local' | 'hf'>('local');
  const [scanning, setScanning] = useState(false);

  // HuggingFace state
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [hfError, setHfError] = useState<string | null>(null);
  const [hfResults, setHfResults] = useState<HfModelItem[]>([]);
  const [selectedRepo, setSelectedRepo] = useState<HfModelItem | null>(null);
  const [repoFiles, setRepoFiles] = useState<HfModelFile[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [downloads, setDownloads] = useState<Record<string, DownloadProgress>>({});

  useEffect(() => {
    const unsub = window.api.models.onDownloadProgress((p) => {
      setDownloads((prev) => ({ ...prev, [p.id]: p }));
      if (p.status === 'completed') {
        onRefreshModels();
      }
    });
    return unsub;
  }, [onRefreshModels]);

  const handleRefresh = async () => {
    setScanning(true);
    try {
      await onRefreshModels();
    } finally {
      setScanning(false);
    }
  };

  const handleChooseDir = async () => {
    const dir = await window.api.settings.selectFolder('選擇 GGUF 模型資料夾');
    if (dir) {
      await onChangeModelsDir(dir);
    }
  };

  const handleImportModels = async () => {
    const res = await window.api.models.importFiles();
    if (res.importedCount > 0) {
      await onRefreshModels();
    }
  };

  const handleRemoveOrDeleteModel = async (model: LocalModel) => {
    if (model.imported) {
      const ok = window.confirm(`確定要從清單移除此匯入模型嗎？\n（不會刪除硬碟上的原始檔案）\n${model.filename}`);
      if (!ok) return;
      await window.api.models.removeImported(model.path);
      await onRefreshModels();
    } else {
      const ok = window.confirm(`確定要永久刪除本地模型檔案嗎？\n${model.filename} (${model.sizeGB} GB)`);
      if (!ok) return;
      await window.api.models.delete(model.path);
      await onRefreshModels();
    }
  };

  const handleSearchHf = async (customQuery?: string) => {
    const q = customQuery !== undefined ? customQuery : query;
    if (customQuery !== undefined) setQuery(customQuery);
    setSearching(true);
    setHfError(null);
    setSelectedRepo(null);
    setRepoFiles([]);
    try {
      const items = await window.api.models.searchHf(q);
      setHfResults(items);
    } catch (err: unknown) {
      setHfError(err instanceof Error ? err.message : '搜尋失敗');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (tab === 'hf' && hfResults.length === 0 && !searching) {
      handleSearchHf('Qwen2.5');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const handleInspectRepo = async (repo: HfModelItem) => {
    setSelectedRepo(repo);
    setLoadingFiles(true);
    setRepoFiles([]);
    try {
      const files = await window.api.models.getHfFiles(repo.id);
      setRepoFiles(files);
    } catch (err: unknown) {
      setHfError(err instanceof Error ? err.message : '無法讀取檔案列表');
    } finally {
      setLoadingFiles(false);
    }
  };

  const handleDownloadFile = async (repo: HfModelItem, file: HfModelFile) => {
    const id = `${repo.id}/${file.filename}`;
    setDownloads((prev) => ({
      ...prev,
      [id]: { id, status: 'downloading', percent: 0, downloadedBytes: 0, totalBytes: file.size, filename: file.filename },
    }));
    try {
      await window.api.models.downloadHfFile({
        id,
        filename: file.filename,
        downloadUrl: file.downloadUrl,
        repoId: repo.id,
      });
    } catch {
      // Progress event handles error/cancel state
    }
  };

  const activeDownloadList = Object.values(downloads).filter((d) => d.status === 'downloading');

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.18em] text-emerald-500 uppercase">
            LLAMADECK · MODEL LIBRARY
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">模型管理</h1>
          <p className="text-sm text-[#8b95a5] mt-1">
            管理本地 GGUF 模型檔案，或直接從 HuggingFace 搜尋與下載最新量化模型。
          </p>
        </div>

        {/* Mode Switch */}
        <div className="flex bg-[#191d24] border border-[#262b36] p-1 rounded-xl">
          <button
            onClick={() => setTab('local')}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'local'
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                : 'text-[#8b95a5] hover:text-white border border-transparent'
            }`}
          >
            <HardDrive className="w-3.5 h-3.5" />
            本地模型 ({localModels.length})
          </button>
          <button
            onClick={() => setTab('hf')}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'hf'
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                : 'text-[#8b95a5] hover:text-white border border-transparent'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            HuggingFace 下載
          </button>
        </div>
      </div>

      {/* Active downloads bar */}
      {activeDownloadList.length > 0 && (
        <div className="bg-[#191d24] border border-emerald-500/30 rounded-2xl p-4 space-y-2.5">
          <div className="text-xs font-semibold text-emerald-400">正在下載 ({activeDownloadList.length})</div>
          {activeDownloadList.map((dl) => (
            <div key={dl.id} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-white font-mono truncate">{dl.filename}</span>
                <div className="flex items-center gap-3 text-[#8b95a5] font-mono shrink-0">
                  <span>
                    {formatBytes(dl.downloadedBytes || 0)} / {formatBytes(dl.totalBytes || 0)}
                  </span>
                  <span>{dl.speedBps ? `${formatBytes(dl.speedBps)}/s` : ''}</span>
                  <span className="text-emerald-400">{dl.percent ?? 0}%</span>
                  <button
                    onClick={() => window.api.models.cancelDownload(dl.id)}
                    className="text-red-400 hover:text-red-300 cursor-pointer"
                    title="取消下載"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="w-full h-1.5 bg-[#252b36] rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all duration-200"
                  style={{ width: `${dl.percent ?? 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'local' ? (
        <div className="space-y-4">
          {/* Directory bar */}
          <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs text-[#8b95a5]">模型掃描資料夾</div>
              <div className="text-xs font-mono text-[#d1d5db] mt-0.5 truncate">{settings.modelsDir}</div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleImportModels}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-[#0c1117] hover:bg-emerald-400 font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                匯入模型 (.gguf)
              </button>
              <button
                onClick={handleChooseDir}
                className="px-3 py-1.5 rounded-lg bg-[#232834] text-[#d1d5db] text-xs hover:bg-[#2c3342] transition-colors cursor-pointer"
              >
                變更目錄
              </button>
              <button
                onClick={() => window.api.settings.openPath(settings.modelsDir)}
                className="px-3 py-1.5 rounded-lg bg-[#232834] text-[#d1d5db] text-xs hover:bg-[#2c3342] transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                開啟資料夾
              </button>
              <button
                onClick={handleRefresh}
                disabled={scanning}
                className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs hover:bg-emerald-500/25 transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
                重新掃描
              </button>
            </div>
          </div>

          {/* Local model list */}
          {localModels.length === 0 ? (
            <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-12 text-center">
              <FileBox className="w-10 h-10 text-[#4b5563] mx-auto mb-3" />
              <div className="text-sm font-medium text-[#d1d5db]">資料夾中尚未找到 .gguf 模型</div>
              <p className="text-xs text-[#6e7787] mt-1">
                你可以將既有的 `.gguf` 檔案放入模型資料夾，或切換到「HuggingFace 下載」直接下載。
              </p>
              <div className="mt-4 flex items-center justify-center gap-2.5 flex-wrap">
                <button
                  onClick={handleImportModels}
                  className="px-4 py-2 rounded-xl bg-emerald-500 text-[#0d1117] font-semibold text-xs hover:bg-emerald-400 transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  匯入現有 .gguf 模型
                </button>
                <button
                  onClick={() => setTab('hf')}
                  className="px-4 py-2 rounded-xl bg-[#232834] text-[#d1d5db] font-medium text-xs hover:bg-[#2c3342] transition-colors cursor-pointer"
                >
                  前往 HuggingFace 下載
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {localModels.map((model) => (
                <div
                  key={model.id}
                  className="bg-[#191d24] border border-[#262b36] hover:border-[#343c4d] rounded-2xl p-4 flex items-center justify-between gap-4 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-white truncate">{model.name}</span>
                      <span className="px-2 py-0.5 rounded-md bg-purple-500/15 border border-purple-500/25 text-purple-300 text-[11px] font-mono">
                        {model.quantization}
                      </span>
                      {model.paramSize && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-500/25 text-sky-300 text-[11px] font-mono">
                          {model.paramSize}
                        </span>
                      )}
                      {model.imported && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/25 text-amber-300 text-[11px]">
                          已匯入
                        </span>
                      )}
                      <span className="text-xs text-[#8b95a5] font-mono">{model.sizeGB} GB</span>
                    </div>
                    <div className="text-[11px] text-[#6e7787] font-mono mt-1 truncate">{model.path}</div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => onSelectModelToRun(model.path)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      載入運行
                    </button>
                    <button
                      onClick={() => window.api.settings.showInFolder(model.path)}
                      className="p-2 rounded-xl bg-[#222733] text-[#8b95a5] hover:text-white hover:bg-[#2c3342] transition-colors cursor-pointer"
                      title="開啟檔案所在位置"
                    >
                      <FolderOpen className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleRemoveOrDeleteModel(model)}
                      className="p-2 rounded-xl bg-[#222733] text-[#8b95a5] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      title={model.imported ? '從清單移除（不刪原檔）' : '刪除檔案'}
                    >
                      {model.imported ? <Unlink className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* HuggingFace Browser */
        <div className="space-y-4">
          <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSearchHf();
              }}
              className="flex gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#6e7787] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="搜尋 HuggingFace GGUF 模型（例如：Qwen2.5-7B、Gemma、Llama-3.2）"
                  className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl pl-10 pr-4 py-2 text-sm text-white placeholder-[#5c6575] focus:outline-none focus:border-emerald-500"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="px-5 py-2 rounded-xl bg-emerald-500 text-[#0d1117] font-semibold text-sm hover:bg-emerald-400 disabled:opacity-50 transition-colors cursor-pointer"
              >
                {searching ? '搜尋中...' : '搜尋'}
              </button>
            </form>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] text-[#6e7787]">熱門關鍵字：</span>
              {QUICK_SEARCHES.map((kw) => (
                <button
                  key={kw}
                  onClick={() => handleSearchHf(kw)}
                  className="px-2.5 py-1 rounded-lg bg-[#222733] text-[#9aa3b2] hover:text-white hover:bg-[#2c3342] text-xs transition-colors cursor-pointer"
                >
                  {kw}
                </button>
              ))}
            </div>
          </div>

          {hfError && (
            <div className="bg-red-500/10 border border-red-500/30 text-red-300 rounded-xl px-4 py-3 text-xs">
              {hfError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Repo list */}
            <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 space-y-2.5 max-h-[520px] overflow-y-auto custom-scroll">
              <div className="text-xs font-semibold text-[#9aa3b2] mb-1">搜尋結果 ({hfResults.length})</div>
              {searching ? (
                <div className="py-12 flex items-center justify-center text-[#8b95a5] text-sm gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  正在搜尋 HuggingFace...
                </div>
              ) : (
                hfResults.map((repo) => (
                  <button
                    key={repo.id}
                    onClick={() => handleInspectRepo(repo)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      selectedRepo?.id === repo.id
                        ? 'bg-emerald-500/10 border-emerald-500/35'
                        : 'bg-[#13171e] border-[#242a36] hover:border-[#343c4d]'
                    }`}
                  >
                    <div className="text-sm font-semibold text-white truncate">{repo.name}</div>
                    <div className="text-[11px] text-[#7c8596] mt-0.5">{repo.author}</div>
                    <div className="flex items-center gap-3 mt-2 text-[11px] text-[#8b95a5] font-mono">
                      <span>↓ {repo.downloads.toLocaleString()}</span>
                      <span>♥ {repo.likes.toLocaleString()}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            {/* Files inside selected repo */}
            <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 space-y-2.5 max-h-[520px] overflow-y-auto custom-scroll">
              <div className="text-xs font-semibold text-[#9aa3b2] mb-1">
                {selectedRepo ? `${selectedRepo.id} — GGUF 檔案` : '請點選左側模型查看可下載的 GGUF 量化檔'}
              </div>

              {loadingFiles ? (
                <div className="py-12 flex items-center justify-center text-[#8b95a5] text-sm gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  讀取檔案清單中...
                </div>
              ) : selectedRepo && repoFiles.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6e7787]">此倉庫中沒有找到 .gguf 檔案</div>
              ) : (
                repoFiles.map((file) => {
                  const dlId = `${selectedRepo?.id}/${file.filename}`;
                  const dl = downloads[dlId];
                  const isDownloading = dl?.status === 'downloading';
                  const isDone = dl?.status === 'completed';

                  return (
                    <div
                      key={file.path}
                      className="p-3 rounded-xl bg-[#13171e] border border-[#242a36] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-mono text-white truncate" title={file.filename}>
                          {file.filename}
                        </div>
                        <div className="text-[11px] text-[#7c8596] font-mono mt-0.5">
                          {formatBytes(file.size)}
                        </div>
                      </div>

                      {isDownloading ? (
                        <span className="text-xs font-mono text-emerald-400 shrink-0">
                          {dl.percent ?? 0}%
                        </span>
                      ) : isDone ? (
                        <span className="text-xs text-emerald-400 font-medium shrink-0">已完成</span>
                      ) : (
                        <button
                          onClick={() => selectedRepo && handleDownloadFile(selectedRepo, file)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 text-xs font-medium flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          下載
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
