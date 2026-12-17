import React, { useEffect, useState } from 'react';
import { Cpu, MemoryStick, Monitor, Sparkles, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';
import type { HardwareInfo, NavTab } from '../types';

interface HardwareViewProps {
  onNavigate: (tab: NavTab) => void;
}

export const HardwareView: React.FC<HardwareViewProps> = ({ onNavigate }) => {
  const [info, setInfo] = useState<HardwareInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const loadHardware = async () => {
    setLoading(true);
    try {
      const data = await window.api.hardware.probe();
      setInfo(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHardware();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.18em] text-emerald-500 uppercase">
            LLAMADECK · HARDWARE PROFILE
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">硬體資訊</h1>
          <p className="text-sm text-[#8b95a5] mt-1">
            自動偵測本機 CPU、記憶體、獨立顯示卡與 CUDA / Vulkan 加速能力。
          </p>
        </div>

        <button
          onClick={loadHardware}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-[#191d24] border border-[#262b36] hover:border-[#374151] text-xs text-[#d1d5db] flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          重新偵測
        </button>
      </div>

      {loading && !info ? (
        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-10 text-center text-sm text-[#8b95a5]">
          正在掃描系統硬體資訊...
        </div>
      ) : info ? (
        <>
          {/* Recommendation Banner */}
          <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-emerald-300">
                  建議推論後端：{info.recommendedBackend}
                </div>
                <p className="text-xs text-[#cfd6e2] mt-1">{info.recommendationReason}</p>
              </div>
            </div>
            <button
              onClick={() => onNavigate('environment')}
              className="px-4 py-2 rounded-xl bg-emerald-500 text-[#0c1117] font-semibold text-xs hover:bg-emerald-400 transition-colors cursor-pointer shrink-0"
            >
              前往下載 {info.recommendedBackend} 引擎
            </button>
          </div>

          {/* Capability Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-[#8b95a5]">NVIDIA CUDA 加速</div>
                <div className="text-sm font-semibold text-white mt-1">
                  {info.cuda.available ? `可用${info.cuda.version ? ` (CUDA ${info.cuda.version})` : ''}` : '未偵測到'}
                </div>
              </div>
              {info.cuda.available ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <XCircle className="w-5 h-5 text-[#5c6575]" />
              )}
            </div>

            <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 flex items-center justify-between">
              <div>
                <div className="text-xs text-[#8b95a5]">Vulkan GPU 加速</div>
                <div className="text-sm font-semibold text-white mt-1">
                  {info.vulkan.available ? '支援（相容 NVIDIA / AMD / Intel）' : '未偵測到'}
                </div>
              </div>
              {info.vulkan.available ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : (
                <XCircle className="w-5 h-5 text-[#5c6575]" />
              )}
            </div>
          </div>

          {/* Detailed Hardware Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* CPU */}
            <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Cpu className="w-4 h-4 text-orange-400" />
                處理器 (CPU)
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-[#232834]">
                  <span className="text-[#8b95a5]">型號</span>
                  <span className="text-white font-mono text-right">{info.cpu.model}</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#232834]">
                  <span className="text-[#8b95a5]">邏輯執行緒數</span>
                  <span className="text-white font-mono">{info.cpu.cores} Threads</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#232834]">
                  <span className="text-[#8b95a5]">架構 / 系統</span>
                  <span className="text-white font-mono">
                    {info.cpu.arch} · {info.cpu.platform}
                  </span>
                </div>
              </div>
            </div>

            {/* RAM */}
            <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <MemoryStick className="w-4 h-4 text-blue-400" />
                系統記憶體 (RAM)
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex justify-between py-1.5 border-b border-[#232834]">
                  <span className="text-[#8b95a5]">總容量</span>
                  <span className="text-white font-mono">{info.ram.totalGB} GB</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#232834]">
                  <span className="text-[#8b95a5]">已使用</span>
                  <span className="text-white font-mono">{info.ram.usedGB} GB</span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-[#232834]">
                  <span className="text-[#8b95a5]">目前可用</span>
                  <span className="text-emerald-400 font-mono">{info.ram.freeGB} GB</span>
                </div>
              </div>
            </div>
          </div>

          {/* GPUs */}
          <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Monitor className="w-4 h-4 text-emerald-400" />
              顯示卡 (GPU)
            </div>

            {info.nvidiaGpus.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {info.nvidiaGpus.map((g, i) => (
                  <div key={i} className="bg-[#13171e] border border-[#242a36] rounded-xl p-4 space-y-1.5 text-xs">
                    <div className="text-sm font-semibold text-white">{g.name}</div>
                    <div className="text-[#8b95a5] font-mono">VRAM: {g.vramGB} GB</div>
                    <div className="text-[#8b95a5] font-mono">驅動版本: {g.driverVersion}</div>
                    <div className="text-[#8b95a5] font-mono">
                      Compute Cap: {g.computeCap} {g.cudaVersion ? `· CUDA ${g.cudaVersion}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}

            {info.allAdapters.length > 0 && (
              <div className="pt-2">
                <div className="text-xs text-[#7c8596] mb-2">系統偵測到的顯示配接器</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {info.allAdapters.map((a, i) => (
                    <div key={i} className="bg-[#13171e] border border-[#242a36] rounded-xl p-3 text-xs">
                      <div className="text-white font-medium">{a.name}</div>
                      <div className="text-[#6e7787] font-mono mt-0.5">
                        驅動: {a.driverVersion} {a.vramGB > 0 ? `· ${a.vramGB} GB` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
};
