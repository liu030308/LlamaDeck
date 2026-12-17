import React, { useMemo, useState } from 'react';
import { Layers, Monitor, MemoryStick, Cpu, Thermometer, Zap } from 'lucide-react';
import { Sparkline, TokenBarChart } from '../components/Sparkline';
import type { ServerStatus, SystemMetrics, TokenStats } from '../types';

interface MonitorViewProps {
  metrics: SystemMetrics | null;
  history: {
    gpu: number[];
    ram: number[];
    cpu: number[];
  };
  tokenStats: TokenStats;
  serverStatus: ServerStatus;
  onToggleTracking: (enabled: boolean) => void;
}

type RangeKey = 'today' | '7d' | '30d' | 'all';

function formatDateKey(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const MonitorView: React.FC<MonitorViewProps> = ({
  metrics,
  history,
  tokenStats,
  serverStatus,
  onToggleTracking,
}) => {
  const [range, setRange] = useState<RangeKey>('today');

  const aggregated = useMemo(() => {
    const daily = tokenStats.daily || {};
    const now = new Date();
    let input = 0;
    let output = 0;
    const bars: Array<{ label: string; input: number; output: number; total: number }> = [];

    if (range === 'today') {
      const key = formatDateKey(now);
      const d = daily[key] || { inputTokens: 0, outputTokens: 0, requests: 0 };
      input = d.inputTokens;
      output = d.outputTokens;
      bars.push({ label: '今日', input, output, total: input + output });
    } else if (range === '7d' || range === '30d') {
      const days = range === '7d' ? 7 : 30;
      const step = range === '30d' ? 3 : 1;
      for (let i = days - 1; i >= 0; i -= step) {
        let bucketIn = 0;
        let bucketOut = 0;
        const endDate = new Date(now);
        endDate.setDate(now.getDate() - i);
        for (let j = 0; j < step && i - j >= 0; j++) {
          const dt = new Date(now);
          dt.setDate(now.getDate() - (i - j));
          const entry = daily[formatDateKey(dt)];
          if (entry) {
            bucketIn += entry.inputTokens;
            bucketOut += entry.outputTokens;
          }
        }
        input += bucketIn;
        output += bucketOut;
        const label = `${endDate.getMonth() + 1}/${endDate.getDate()}`;
        bars.push({ label, input: bucketIn, output: bucketOut, total: bucketIn + bucketOut });
      }
    } else {
      const keys = Object.keys(daily).sort();
      for (const k of keys) {
        const entry = daily[k];
        input += entry.inputTokens;
        output += entry.outputTokens;
      }
      const recentKeys = keys.slice(-10);
      if (recentKeys.length === 0) {
        bars.push({ label: '累計', input: 0, output: 0, total: 0 });
      } else {
        for (const k of recentKeys) {
          const entry = daily[k];
          bars.push({
            label: k.slice(5).replace('-', '/'),
            input: entry.inputTokens,
            output: entry.outputTokens,
            total: entry.inputTokens + entry.outputTokens,
          });
        }
      }
    }

    return { input, output, total: input + output, bars };
  }, [tokenStats.daily, range]);

  const gpu = metrics?.gpu;
  const ram = metrics?.ram;
  const cpu = metrics?.cpu;
  const isConnected = Boolean(metrics);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.18em] text-emerald-500 uppercase">
            LLAMADECK · LIVE MONITOR
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">系統監測</h1>
          <p className="text-sm text-[#8b95a5] mt-1">
            實時查看電腦資源使用情況，幫助你了解 AI 模型運行時的硬體負載。
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#191d24] border border-[#262b36] text-xs text-[#9aa3b2] mt-2">
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]' : 'bg-amber-400 animate-pulse'
            }`}
          />
          <span>{isConnected ? '即時連線中' : '正在連接'}</span>
        </div>
      </div>

      {/* 4 Hardware Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* VRAM */}
        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 flex flex-col justify-between min-h-[196px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8b95a5]">顯存 VRAM</span>
            <div className="w-8 h-8 rounded-lg bg-[#222732] flex items-center justify-center text-[#9aa3b2]">
              <Layers className="w-4 h-4" />
            </div>
          </div>

          <div className="my-3">
            <div className="text-3xl font-bold text-white tracking-tight">
              {gpu?.available ? `${gpu.vramPercent}%` : '--'}
            </div>
            <div className="text-xs text-[#8b95a5] mt-1 font-mono">
              {gpu?.available ? `${gpu.vramUsedGB.toFixed(1)} GB / ${gpu.vramTotalGB.toFixed(1)} GB` : '未偵測到獨立顯卡'}
            </div>
          </div>

          <div>
            <div className="w-full h-1.5 bg-[#252b36] rounded-full overflow-hidden">
              <div
                className="h-full bg-purple-500 rounded-full transition-all duration-300"
                style={{ width: `${gpu?.vramPercent ?? 0}%` }}
              />
            </div>
            <div className="text-[11px] text-[#6e7787] mt-2 font-mono">
              {gpu?.available ? `剩餘 ${gpu.vramFreeGB.toFixed(1)} GB` : '僅使用系統記憶體'}
            </div>
          </div>
        </div>

        {/* GPU */}
        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 flex flex-col justify-between min-h-[196px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8b95a5]">顯卡 GPU</span>
            <div className="w-8 h-8 rounded-lg bg-[#222732] flex items-center justify-center text-[#9aa3b2]">
              <Monitor className="w-4 h-4" />
            </div>
          </div>

          <div className="my-2">
            <div className="text-3xl font-bold text-white tracking-tight">
              {gpu?.available ? `${gpu.utilization}%` : '--'}
            </div>
            <div className="text-xs text-[#8b95a5] mt-1 truncate" title={gpu?.name}>
              {gpu?.name || '偵測中...'}
            </div>
            {gpu?.available && (
              <div className="flex items-center gap-3 mt-1.5 text-[11px] text-[#8b95a5] font-mono">
                <span className="flex items-center gap-1">
                  <Thermometer className="w-3 h-3 text-emerald-400" />
                  {gpu.temperature.toFixed(1)} °C
                </span>
                <span className="flex items-center gap-1">
                  <Zap className="w-3 h-3 text-amber-400" />
                  {gpu.powerWatts.toFixed(0)} W
                </span>
              </div>
            )}
          </div>

          <Sparkline data={history.gpu} color="#22c55e" />
        </div>

        {/* RAM */}
        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 flex flex-col justify-between min-h-[196px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8b95a5]">運行內存 RAM</span>
            <div className="w-8 h-8 rounded-lg bg-[#222732] flex items-center justify-center text-[#9aa3b2]">
              <MemoryStick className="w-4 h-4" />
            </div>
          </div>

          <div className="my-2">
            <div className="text-3xl font-bold text-white tracking-tight">
              {ram ? `${ram.percent}%` : '--'}
            </div>
            <div className="text-xs text-[#8b95a5] mt-1 font-mono">
              {ram ? `${ram.usedGB.toFixed(1)} GB / ${ram.totalGB.toFixed(1)} GB` : '-- / --'}
            </div>
          </div>

          <div className="space-y-2">
            <div className="w-full h-1.5 bg-[#252b36] rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-300"
                style={{ width: `${ram?.percent ?? 0}%` }}
              />
            </div>
            <Sparkline data={history.ram} color="#3b82f6" height={24} />
          </div>
        </div>

        {/* CPU */}
        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 flex flex-col justify-between min-h-[196px]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#8b95a5]">處理器 CPU</span>
            <div className="w-8 h-8 rounded-lg bg-[#222732] flex items-center justify-center text-[#9aa3b2]">
              <Cpu className="w-4 h-4" />
            </div>
          </div>

          <div className="my-2">
            <div className="text-3xl font-bold text-white tracking-tight">
              {cpu ? `${cpu.percent}%` : '--'}
            </div>
            <div className="text-xs text-[#8b95a5] mt-1">
              整體使用率 {cpu ? `· ${cpu.cores} 執行緒` : ''}
            </div>
          </div>

          <div className="space-y-2">
            <div className="w-full h-1.5 bg-[#252b36] rounded-full overflow-hidden">
              <div
                className="h-full bg-orange-500 rounded-full transition-all duration-300"
                style={{ width: `${cpu?.percent ?? 0}%` }}
              />
            </div>
            <Sparkline data={history.cpu} color="#f97316" height={24} />
          </div>
        </div>
      </div>

      {/* Bottom Token Usage + Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left: Token Usage Stats */}
        <div className="lg:col-span-2 bg-[#191d24] border border-[#262b36] rounded-2xl p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">Token 用量統計</h2>
              <p className="text-xs text-[#7c8596] mt-0.5">本機 AI 模型使用量（自動從 llama-server /metrics 與對話頁彙整）</p>
            </div>
          </div>

          {/* Range Tabs */}
          <div className="grid grid-cols-4 bg-[#12151b] p-1 rounded-xl border border-[#232834]">
            {(
              [
                ['today', '今日'],
                ['7d', '最近7天'],
                ['30d', '最近30天'],
                ['all', '累計'],
              ] as Array<[RangeKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setRange(key)}
                className={`py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer ${
                  range === key
                    ? 'bg-[#222834] text-emerald-400 shadow-sm border border-[#2f3747]'
                    : 'text-[#8b95a5] hover:text-white border border-transparent'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* 3 Summary Stat Boxes */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#13171e] border border-[#242a36] rounded-xl p-3.5">
              <div className="text-xs text-[#8b95a5]">輸入 Token</div>
              <div className="text-2xl font-bold text-emerald-400 mt-1 font-mono">
                {aggregated.input.toLocaleString()}
              </div>
            </div>
            <div className="bg-[#13171e] border border-[#242a36] rounded-xl p-3.5">
              <div className="text-xs text-[#8b95a5]">輸出 Token</div>
              <div className="text-2xl font-bold text-blue-400 mt-1 font-mono">
                {aggregated.output.toLocaleString()}
              </div>
            </div>
            <div className="bg-[#13171e] border border-[#242a36] rounded-xl p-3.5">
              <div className="text-xs text-[#8b95a5]">總 Token</div>
              <div className="text-2xl font-bold text-white mt-1 font-mono">
                {aggregated.total.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Bar Chart */}
          <TokenBarChart data={aggregated.bars} />
        </div>

        {/* Right: Token Details */}
        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">Token 統計詳情</h2>
                <p className="text-xs text-[#7c8596] mt-0.5">當前模型運行用量</p>
              </div>
              {/* Toggle Switch */}
              <button
                type="button"
                role="switch"
                aria-checked={tokenStats.enabled}
                onClick={() => onToggleTracking(!tokenStats.enabled)}
                className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer ${
                  tokenStats.enabled ? 'bg-emerald-500' : 'bg-[#2c3342]'
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${
                    tokenStats.enabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm">
              <div className="flex items-center justify-between py-2 border-b border-[#232834]">
                <span className="text-[#8b95a5]">統計狀態</span>
                <span
                  className={`font-medium ${
                    serverStatus.state === 'running' ? 'text-emerald-400' : 'text-[#9aa3b2]'
                  }`}
                >
                  {serverStatus.state === 'running'
                    ? '運行中'
                    : serverStatus.state === 'starting'
                    ? '啟動中'
                    : '未運行'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#232834]">
                <span className="text-[#8b95a5]">當前引擎</span>
                <span className="text-[#e5e7eb] font-mono text-xs">
                  {serverStatus.state === 'running' ? 'llama.cpp' : '—'}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#232834]">
                <span className="text-[#8b95a5]">運行模型</span>
                <span className="text-[#e5e7eb] text-xs truncate max-w-[160px]" title={serverStatus.modelName}>
                  {serverStatus.state === 'running' ? serverStatus.modelName : '—'}
                </span>
              </div>
            </div>
          </div>

          {/* Real-time Speeds */}
          <div>
            <div className="text-xs font-semibold text-[#cfd6e2] mb-3">實時速度</div>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#13171e] border border-[#242a36] rounded-xl p-3.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#6e7787]">Prompt</span>
                  <span className="text-emerald-400 font-medium">輸入速度</span>
                </div>
                <div className="mt-3 text-xl font-bold text-emerald-400 font-mono">
                  {tokenStats.lastInputSpeed.toFixed(2)}{' '}
                  <span className="text-xs font-normal text-[#8b95a5]">t/s</span>
                </div>
              </div>

              <div className="bg-[#13171e] border border-[#242a36] rounded-xl p-3.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#6e7787]">Gen</span>
                  <span className="text-blue-400 font-medium">輸出速度</span>
                </div>
                <div className="mt-3 text-xl font-bold text-blue-400 font-mono">
                  {tokenStats.lastOutputSpeed.toFixed(2)}{' '}
                  <span className="text-xs font-normal text-[#8b95a5]">t/s</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
