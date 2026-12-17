import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Trash2,
  PlayCircle,
  Layers,
  Boxes,
  Copy,
  Check,
  Sparkles,
  Square,
  Bot,
  User,
} from 'lucide-react';
import type { LanInfo, NavTab, ServerStatus, SystemMetrics } from '../types';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  speed?: number;
  tokens?: number;
}

interface HomeViewProps {
  serverStatus: ServerStatus;
  metrics: SystemMetrics | null;
  lanInfo: LanInfo;
  apiKey: string;
  localModelCount: number;
  hasEngine: boolean;
  onNavigate: (tab: NavTab) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  serverStatus,
  metrics,
  lanInfo,
  apiKey,
  localModelCount,
  hasEngine,
  onNavigate,
}) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('你是一個有幫助、回答簡潔準確的繁體中文 AI 助手。');
  const [showSystemPrompt, setShowSystemPrompt] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const isRunning = serverStatus.state === 'running';
  const isLanMode = serverStatus.host === '0.0.0.0';
  const displayEndpoint = isRunning
    ? isLanMode && lanInfo.primaryIp
      ? `http://${lanInfo.primaryIp}:${serverStatus.port}/v1`
      : `${serverStatus.url}/v1`
    : 'http://127.0.0.1:8080/v1';

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const copyEndpoint = () => {
    if (!isRunning) return;
    navigator.clipboard.writeText(displayEndpoint);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleStopGeneration = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const handleSend = async () => {
    const trimmed = input.trim();
    if (!trimmed || !isRunning || streaming) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: trimmed,
    };
    const assistantId = `a_${Date.now() + 1}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, assistantMsg]);
    setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    const startedAt = performance.now();
    let generatedChunks = 0;
    let promptTokens = 0;
    let completionTokens = 0;
    let predictedPerSec: number | undefined;
    let promptPerSec: number | undefined;

    try {
      const apiMessages = [
        ...(systemPrompt.trim() ? [{ role: 'system', content: systemPrompt.trim() }] : []),
        ...nextHistory.map((m) => ({ role: m.role, content: m.content })),
      ];

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey.trim()) {
        headers.Authorization = `Bearer ${apiKey.trim()}`;
      }

      const res = await fetch(`${serverStatus.url}/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: serverStatus.modelName || 'local-model',
          messages: apiMessages,
          stream: true,
          stream_options: { include_usage: true },
        }),
        signal: controller.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (payload === '[DONE]') continue;

          try {
            const parsed = JSON.parse(payload);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              generatedChunks += 1;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: m.content + delta } : m))
              );
            }
            if (parsed.usage) {
              promptTokens = parsed.usage.prompt_tokens || promptTokens;
              completionTokens = parsed.usage.completion_tokens || completionTokens;
            }
            if (parsed.timings) {
              if (typeof parsed.timings.predicted_per_second === 'number') {
                predictedPerSec = parsed.timings.predicted_per_second;
              }
              if (typeof parsed.timings.prompt_per_second === 'number') {
                promptPerSec = parsed.timings.prompt_per_second;
              }
              if (typeof parsed.timings.predicted_n === 'number') {
                completionTokens = parsed.timings.predicted_n;
              }
              if (typeof parsed.timings.prompt_n === 'number') {
                promptTokens = parsed.timings.prompt_n;
              }
            }
          } catch {
            // Ignore partial JSON lines
          }
        }
      }

      const elapsedSec = Math.max(0.05, (performance.now() - startedAt) / 1000);
      const finalTokens = completionTokens || generatedChunks;
      const finalSpeed = predictedPerSec ?? Number((finalTokens / elapsedSec).toFixed(2));

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, speed: Number(finalSpeed.toFixed(2)), tokens: finalTokens } : m
        )
      );

      // Update speed telemetry in configStore
      if (window.api?.stats && (promptPerSec !== undefined || finalSpeed > 0)) {
        window.api.stats.record({
          inputTokens: 0, // /metrics already tracks totals; record speed only to avoid double-counting
          outputTokens: 0,
          inputSpeed: promptPerSec,
          outputSpeed: finalSpeed,
          requests: 1,
        });
      }
    } catch (err: unknown) {
      const isAbort = err instanceof DOMException && err.name === 'AbortError';
      if (!isAbort) {
        const msg = err instanceof Error ? err.message : String(err);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? { ...m, content: m.content || `[連線錯誤] 無法呼叫模型 API：${msg}` }
              : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  return (
    <div className="flex flex-col h-full gap-5">
      {/* Top Hero / Quick Status */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.18em] text-emerald-500 uppercase">
            LLAMADECK · WORKSPACE
          </div>
          <h1 className="text-2xl font-bold text-white mt-1">本機 AI 控制中心</h1>
        </div>

        <div className="flex items-center gap-2.5">
          {!hasEngine && (
            <button
              onClick={() => onNavigate('environment')}
              className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-medium hover:bg-amber-500/25 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Boxes className="w-3.5 h-3.5" />
              尚未設定 llama.cpp 引擎
            </button>
          )}
          <button
            onClick={() => onNavigate('models')}
            className="px-3.5 py-2 rounded-xl bg-[#191d24] border border-[#262b36] text-[#cfd6e2] text-xs font-medium hover:border-[#364052] transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            模型庫 ({localModelCount})
          </button>
          <button
            onClick={() => onNavigate('run')}
            className="px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-medium hover:bg-emerald-500/25 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            {isRunning ? '管理運行中模型' : '啟動模型'}
          </button>
        </div>
      </div>

      {/* Quick Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 shrink-0">
        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 flex items-center justify-between">
          <div className="min-w-0">
            <div className="text-xs text-[#8b95a5]">服務狀態</div>
            <div className="text-sm font-semibold text-white mt-1 truncate">
              {isRunning ? serverStatus.modelName : '尚未啟動模型'}
            </div>
            <div className="text-[11px] text-[#6e7787] mt-0.5">
              {isRunning ? `PID ${serverStatus.pid}` : '前往「運行」頁面一鍵啟動'}
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium shrink-0 ${
              isRunning
                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                : 'bg-[#232834] text-[#8b95a5]'
            }`}
          >
            {isRunning ? '運行中' : '待機'}
          </span>
        </div>

        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs text-[#8b95a5] flex items-center gap-1.5">
              <span>OpenAI 相容 API 端點</span>
              {isRunning && isLanMode && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono">
                  LAN
                </span>
              )}
            </div>
            <div className="text-sm font-mono text-sky-400 mt-1 truncate">
              {displayEndpoint}
            </div>
            <div className="text-[11px] text-[#6e7787] mt-0.5">
              {isRunning && isLanMode ? '區域網其他裝置可直接填入此位址' : '支援 Cursor / cc-haha / Open WebUI'}
            </div>
          </div>
          <button
            onClick={copyEndpoint}
            disabled={!isRunning}
            className="p-2 rounded-lg bg-[#222733] text-[#9aa3b2] hover:text-white disabled:opacity-40 transition-colors cursor-pointer shrink-0"
            title="複製 API 端點"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>

        <div className="bg-[#191d24] border border-[#262b36] rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-[#8b95a5]">即時硬體負載</div>
            <div className="text-sm font-mono text-white mt-1">
              {metrics?.gpu.available
                ? `VRAM ${metrics.gpu.vramUsedGB.toFixed(1)}/${metrics.gpu.vramTotalGB.toFixed(1)}G · GPU ${metrics.gpu.utilization}%`
                : `RAM ${metrics?.ram.percent ?? 0}% · CPU ${metrics?.cpu.percent ?? 0}%`}
            </div>
            <div className="text-[11px] text-[#6e7787] mt-0.5">
              {metrics?.gpu.available ? `${metrics.gpu.temperature}°C · ${metrics.gpu.powerWatts}W` : '純 CPU 推論模式'}
            </div>
          </div>
          <button
            onClick={() => onNavigate('monitor')}
            className="text-xs text-emerald-400 hover:underline cursor-pointer shrink-0"
          >
            詳細監測 →
          </button>
        </div>
      </div>

      {/* Built-in Chat Test Area */}
      <div className="flex-1 min-h-0 bg-[#191d24] border border-[#262b36] rounded-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-3 border-b border-[#242a36] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span className="text-sm font-semibold text-white">內建對話測試</span>
            {isRunning && (
              <span className="text-[11px] px-2 py-0.5 rounded-md bg-[#232834] text-[#9aa3b2] font-mono">
                {serverStatus.modelName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowSystemPrompt((v) => !v)}
              className="px-2.5 py-1 rounded-lg text-xs text-[#9aa3b2] hover:text-white hover:bg-[#232834] transition-colors cursor-pointer"
            >
              系統提示詞
            </button>
            <button
              onClick={() => setMessages([])}
              disabled={messages.length === 0 || streaming}
              className="p-1.5 rounded-lg text-[#8b95a5] hover:text-red-400 hover:bg-[#232834] disabled:opacity-40 transition-colors cursor-pointer"
              title="清除對話"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showSystemPrompt && (
          <div className="px-5 py-2.5 bg-[#13171e] border-b border-[#242a36]">
            <label className="text-[11px] text-[#8b95a5] block mb-1">System Prompt</label>
            <input
              type="text"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              className="w-full bg-[#191d24] border border-[#2b3140] rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto custom-scroll p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mb-3">
                <Bot className="w-6 h-6" />
              </div>
              <div className="text-sm font-medium text-[#d1d5db]">
                {isRunning ? '模型已就緒，開始測試對話吧！' : '尚未啟動任何模型'}
              </div>
              <p className="text-xs text-[#6e7787] mt-1 max-w-md">
                {isRunning
                  ? '輸入任何訊息即可透過 OpenAI 相容介面即時串流測試，並自動記錄 Token 速度。'
                  : '請先到「環境」下載或指定 llama-server.exe，再到「模型」下載或選擇 GGUF 檔案並啟動。'}
              </p>
              {!isRunning && (
                <button
                  onClick={() => onNavigate('run')}
                  className="mt-4 px-4 py-2 rounded-xl bg-emerald-500 text-[#0d1117] font-semibold text-xs hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  前往啟動模型
                </button>
              )}
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {msg.role === 'assistant' && (
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                )}
                <div
                  className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    msg.role === 'user'
                      ? 'bg-emerald-600/25 border border-emerald-500/30 text-white'
                      : 'bg-[#13171e] border border-[#252b37] text-[#e5e7eb]'
                  }`}
                >
                  {msg.content || (streaming ? '思考中...' : '')}
                  {msg.role === 'assistant' && msg.speed !== undefined && (
                    <div className="mt-2 pt-1.5 border-t border-[#232834] text-[11px] font-mono text-[#7c8596] flex items-center gap-3">
                      <span className="text-emerald-400">{msg.speed} t/s</span>
                      {msg.tokens ? <span>{msg.tokens} tokens</span> : null}
                    </div>
                  )}
                </div>
                {msg.role === 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/25 flex items-center justify-center text-sky-400 shrink-0 mt-0.5">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Input */}
        <div className="p-3.5 border-t border-[#242a36] bg-[#151920]">
          <div className="flex items-end gap-2.5">
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              disabled={!isRunning || streaming}
              placeholder={isRunning ? '輸入訊息與本機模型對話... (Enter 送出，Shift+Enter 換行)' : '請先啟動 llama-server 後即可開始對話'}
              className="flex-1 resize-none bg-[#11141a] border border-[#282e3b] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#5c6575] focus:outline-none focus:border-emerald-500 disabled:opacity-50"
            />
            {streaming ? (
              <button
                onClick={handleStopGeneration}
                className="px-4 py-2.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 transition-colors flex items-center gap-1.5 text-sm font-medium cursor-pointer shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
                停止
              </button>
            ) : (
              <button
                onClick={handleSend}
                disabled={!isRunning || !input.trim()}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 text-[#0b1015] font-semibold hover:bg-emerald-400 disabled:opacity-40 transition-colors flex items-center gap-1.5 text-sm cursor-pointer shrink-0"
              >
                <Send className="w-4 h-4" />
                送出
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
