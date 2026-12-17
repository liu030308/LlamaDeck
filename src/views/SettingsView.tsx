import React, { useEffect, useState } from 'react';
import {
  FolderOpen,
  Save,
  RotateCcw,
  Check,
  RefreshCw,
  Download,
  ExternalLink,
  Upload,
  ShieldCheck,
  Rocket,
  Loader2,
} from 'lucide-react';
import type { AppInfo, AppSettings, DownloadProgress, UpdateCheckResult } from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  appInfo: AppInfo | null;
  updateResult: UpdateCheckResult | null;
  onUpdateResult: (res: UpdateCheckResult | null) => void;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onResetTokenStats: () => Promise<void>;
  onReloadAfterRestore: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  appInfo,
  updateResult,
  onUpdateResult,
  onUpdateSettings,
  onResetTokenStats,
  onReloadAfterRestore,
}) => {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [saved, setSaved] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateDownload, setUpdateDownload] = useState<DownloadProgress | null>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    const unsub = window.api.updater?.onDownloadProgress((p) => {
      setUpdateDownload(p);
    });
    return unsub;
  }, []);

  const handleSave = async () => {
    await onUpdateSettings(draft);
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const pickFolder = async (key: 'modelsDir' | 'enginesDir', title: string) => {
    const dir = await window.api.settings.selectFolder(title);
    if (dir) setDraft((prev) => ({ ...prev, [key]: dir }));
  };

  const pickExe = async () => {
    const file = await window.api.settings.selectFile({
      title: '選擇 llama-server.exe',
      filters: [{ name: 'Executable', extensions: ['exe'] }],
    });
    if (file) setDraft((prev) => ({ ...prev, llamaServerPath: file }));
  };

  const handleResetStats = async () => {
    if (window.confirm('確定要清除所有歷史 Token 用量統計紀錄嗎？')) {
      await onResetTokenStats();
    }
  };

  const handleCheckUpdate = async () => {
    setCheckingUpdate(true);
    try {
      const res = await window.api.updater.check();
      onUpdateResult(res);
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleDownloadUpdate = async () => {
    if (!updateResult?.downloadAsset) return;
    const asset = updateResult.downloadAsset;
    const id = `app-update-${updateResult.latestVersion}`;
    setUpdateDownload({ id, status: 'downloading', percent: 0, assetName: asset.name });
    try {
      await window.api.updater.download({
        id,
        assetName: asset.name,
        downloadUrl: asset.downloadUrl,
      });
    } catch {
      // Progress event updates error state
    }
  };

  const handleExportBackup = async () => {
    setBackupNotice(null);
    const res = await window.api.settings.exportBackup();
    if (res.saved) {
      setBackupNotice(`已匯出備份至 ${res.filePath}`);
    }
  };

  const handleImportBackup = async () => {
    setBackupNotice(null);
    try {
      const res = await window.api.settings.importBackup();
      if (res.restored) {
        await onReloadAfterRestore();
        setBackupNotice('已成功還原設定、啟動預設與 Token 統計紀錄！');
      }
    } catch (err: unknown) {
      setBackupNotice(err instanceof Error ? `還原失敗：${err.message}` : '還原失敗');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <div className="text-[11px] font-semibold tracking-[0.18em] text-emerald-500 uppercase">
          LLAMADECK · PREFERENCES
        </div>
        <h1 className="text-2xl font-bold text-white mt-1">系統設置</h1>
        <p className="text-sm text-[#8b95a5] mt-1">
          檢查版本更新、保留設定資料、自訂預設目錄與網路端點。
        </p>
      </div>

      {/* Version & Update Checker */}
      <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm font-semibold text-white">版本與更新</h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 text-xs font-mono">
                v{appInfo?.version || '1.0.0'}
              </span>
            </div>
            <div className="text-xs text-[#7c8596] mt-1 flex items-center gap-2 flex-wrap">
              <span>作者：{appInfo?.author || 'J.-W. Liu'}</span>
              <span>·</span>
              <button
                onClick={() =>
                  window.api.settings.openExternal(`https://github.com/${draft.updateRepo || 'liu030308/LlamaDeck'}`)
                }
                className="text-sky-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                GitHub ({draft.updateRepo || 'liu030308/LlamaDeck'})
                <ExternalLink className="w-3 h-3" />
              </button>
            </div>
          </div>

          <button
            onClick={handleCheckUpdate}
            disabled={checkingUpdate}
            className="px-4 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/25 text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {checkingUpdate ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            {checkingUpdate ? '檢查中...' : '檢查更新'}
          </button>
        </div>

        {/* Auto-check toggle */}
        <div className="flex items-center justify-between bg-[#13171e] border border-[#242a36] rounded-xl p-3">
          <div>
            <div className="text-xs font-medium text-white">啟動時自動檢查更新</div>
            <div className="text-[11px] text-[#7c8596] mt-0.5">
              從 GitHub Releases 檢查是否有新版本可下載
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={draft.autoCheckUpdates !== false}
            onClick={() => {
              const next = draft.autoCheckUpdates === false;
              setDraft({ ...draft, autoCheckUpdates: next });
              onUpdateSettings({ autoCheckUpdates: next });
            }}
            className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
              draft.autoCheckUpdates !== false ? 'bg-emerald-500' : 'bg-[#2c3342]'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                draft.autoCheckUpdates !== false ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Update check result */}
        {updateResult && (
          <div
            className={`rounded-xl p-4 border text-xs space-y-2.5 ${
              updateResult.status === 'update-available'
                ? 'bg-emerald-500/10 border-emerald-500/35'
                : updateResult.status === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-[#13171e] border-[#242a36] text-[#cfd6e2]'
            }`}
          >
            {updateResult.status === 'update-available' ? (
              <>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="text-sm font-semibold text-emerald-300">
                    發現新版本 v{updateResult.latestVersion}！
                  </div>
                  <button
                    onClick={() => window.api.settings.openExternal(updateResult.htmlUrl)}
                    className="text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    查看更新日誌
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                {updateResult.releaseNotes && (
                  <div className="text-[#cfd6e2] whitespace-pre-wrap max-h-28 overflow-y-auto custom-scroll bg-[#11141a] rounded-lg p-2.5 border border-[#242a36]">
                    {updateResult.releaseNotes}
                  </div>
                )}

                <div className="text-[11px] text-[#9aa3b2]">
                  更新為新版 `.exe` 後，你的所有設定、匯入模型清單、啟動預設與 Token 統計皆會自動保留。
                </div>

                {updateDownload?.status === 'downloading' ? (
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono text-[11px] text-emerald-300">
                      <span>正在下載 {updateDownload.assetName}...</span>
                      <span>{updateDownload.percent ?? 0}%</span>
                    </div>
                    <div className="w-full h-1.5 bg-[#252b36] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-200"
                        style={{ width: `${updateDownload.percent ?? 0}%` }}
                      />
                    </div>
                  </div>
                ) : updateDownload?.status === 'completed' && updateDownload.destPath ? (
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      onClick={() => window.api.updater.launchNewVersion(updateDownload.destPath!)}
                      className="px-4 py-2 rounded-xl bg-emerald-500 text-[#0c1117] font-semibold hover:bg-emerald-400 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      立即啟動新版本並關閉舊版
                    </button>
                    <button
                      onClick={() => window.api.settings.showInFolder(updateDownload.destPath!)}
                      className="px-3 py-2 rounded-xl bg-[#222733] text-[#d1d5db] hover:bg-[#2c3342] flex items-center gap-1.5 cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      開啟下載位置
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 flex-wrap">
                    {updateResult.downloadAsset && (
                      <button
                        onClick={handleDownloadUpdate}
                        className="px-4 py-2 rounded-xl bg-emerald-500 text-[#0c1117] font-semibold hover:bg-emerald-400 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        下載新版本（{(updateResult.downloadAsset.size / 1024 ** 2).toFixed(1)} MB）
                      </button>
                    )}
                    <button
                      onClick={() => window.api.settings.openExternal(updateResult.htmlUrl)}
                      className="px-3 py-2 rounded-xl bg-[#222733] text-[#d1d5db] hover:bg-[#2c3342] flex items-center gap-1.5 cursor-pointer"
                    >
                      前往 GitHub 下載
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </>
            ) : updateResult.status === 'up-to-date' ? (
              <div className="flex items-center gap-2 text-emerald-400">
                <Check className="w-4 h-4" />
                <span>目前已是最新版本 (v{updateResult.currentVersion})。</span>
              </div>
            ) : (
              <div>{updateResult.message || '無法取得更新資訊'}</div>
            )}
          </div>
        )}
      </div>

      {/* Persistent Settings & Backup */}
      <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          版本更新資料保留與備份
        </div>
        <p className="text-xs text-[#8b95a5] leading-relaxed">
          所有設定檔（<code className="text-[#cfd6e2]">settings.json</code>、啟動預設 <code className="text-[#cfd6e2]">presets.json</code>、Token 紀錄 <code className="text-[#cfd6e2]">token-stats.json</code> 與已匯入模型路徑）皆獨立保存在系統設定目錄中；日後替換新版 <code className="text-[#cfd6e2]">LlamaDeck.exe</code> 時會自動沿用並無痛升級。
        </p>

        <div className="bg-[#12151b] border border-[#242a36] rounded-xl p-3 flex items-center justify-between gap-2">
          <code className="text-[11px] text-[#9aa3b2] truncate">{appInfo?.dataDir || '%APPDATA%\\llamadeck'}</code>
          <button
            onClick={() => appInfo?.dataDir && window.api.settings.openPath(appInfo.dataDir)}
            className="px-2.5 py-1 rounded-lg bg-[#222733] text-xs text-[#d1d5db] hover:bg-[#2c3342] flex items-center gap-1 shrink-0 cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            開啟資料目錄
          </button>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap pt-1">
          <button
            onClick={handleExportBackup}
            className="px-3.5 py-2 rounded-xl bg-[#222733] hover:bg-[#2c3342] text-xs text-[#e5e7eb] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            匯出設定備份 (.json)
          </button>
          <button
            onClick={handleImportBackup}
            className="px-3.5 py-2 rounded-xl bg-[#222733] hover:bg-[#2c3342] text-xs text-[#e5e7eb] flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-emerald-400" />
            匯入還原設定
          </button>
        </div>
        {backupNotice && <div className="text-xs text-emerald-400">{backupNotice}</div>}
      </div>

      {/* Paths & Network Preferences */}
      <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-5">
        {/* Models dir */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#cfd6e2]">GGUF 模型存放資料夾</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={draft.modelsDir}
              onChange={(e) => setDraft({ ...draft, modelsDir: e.target.value })}
              className="flex-1 bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              onClick={() => pickFolder('modelsDir', '選擇模型資料夾')}
              className="px-3 py-2 rounded-xl bg-[#222733] text-[#d1d5db] hover:bg-[#2c3342] text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              選擇
            </button>
          </div>
        </div>

        {/* Engines dir */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#cfd6e2]">llama.cpp 引擎存放資料夾</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={draft.enginesDir}
              onChange={(e) => setDraft({ ...draft, enginesDir: e.target.value })}
              className="flex-1 bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              onClick={() => pickFolder('enginesDir', '選擇引擎資料夾')}
              className="px-3 py-2 rounded-xl bg-[#222733] text-[#d1d5db] hover:bg-[#2c3342] text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              選擇
            </button>
          </div>
        </div>

        {/* llama-server.exe */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#cfd6e2]">llama-server.exe 路徑</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={draft.llamaServerPath}
              onChange={(e) => setDraft({ ...draft, llamaServerPath: e.target.value })}
              placeholder="尚未設定"
              className="flex-1 bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-xs font-mono text-white placeholder-[#5c6575] focus:outline-none focus:border-emerald-500"
            />
            <button
              onClick={pickExe}
              className="px-3 py-2 rounded-xl bg-[#222733] text-[#d1d5db] hover:bg-[#2c3342] text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              瀏覽
            </button>
          </div>
        </div>

        {/* Default Host / Port */}
        <div className="space-y-3">
          <div className="flex items-center justify-between bg-[#13171e] border border-[#242a36] rounded-xl p-3">
            <div>
              <div className="text-xs font-medium text-white">預設允許區域網連線 (LAN)</div>
              <div className="text-[11px] text-[#7c8596] mt-0.5">
                開啟後預設 Host 會設為 0.0.0.0，啟動時自動開放給區域網內其他裝置連線
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={draft.defaultHost === '0.0.0.0'}
              onClick={() =>
                setDraft({
                  ...draft,
                  defaultHost: draft.defaultHost === '0.0.0.0' ? '127.0.0.1' : '0.0.0.0',
                })
              }
              className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${
                draft.defaultHost === '0.0.0.0' ? 'bg-emerald-500' : 'bg-[#2c3342]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                  draft.defaultHost === '0.0.0.0' ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#cfd6e2]">預設 Host</label>
              <input
                type="text"
                value={draft.defaultHost}
                onChange={(e) => setDraft({ ...draft, defaultHost: e.target.value })}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[#cfd6e2]">預設 Port</label>
              <input
                type="number"
                value={draft.defaultPort}
                onChange={(e) => setDraft({ ...draft, defaultPort: Number(e.target.value) || 8080 })}
                className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        {/* HuggingFace endpoint */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-[#cfd6e2]">HuggingFace 下載端點</label>
          <input
            type="text"
            value={draft.hfEndpoint}
            onChange={(e) => setDraft({ ...draft, hfEndpoint: e.target.value })}
            placeholder="https://huggingface.co"
            className="w-full bg-[#12151b] border border-[#282e3b] rounded-xl px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-emerald-500"
          />
          <p className="text-[11px] text-[#6e7787]">預設為官方 https://huggingface.co，若有自訂鏡像站可在此替換。</p>
        </div>

        <div className="pt-2 flex items-center justify-between border-t border-[#242a36]">
          <button
            onClick={handleResetStats}
            className="px-3.5 py-2 rounded-xl bg-red-500/10 border border-red-500/25 text-red-300 hover:bg-red-500/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            清除 Token 統計紀錄
          </button>

          <button
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-emerald-500 text-[#0c1117] hover:bg-emerald-400 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            {saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saved ? '已儲存' : '儲存設定'}
          </button>
        </div>
      </div>
    </div>
  );
};
