import os from 'node:os';
import { execFile } from 'node:child_process';

function getCpuTimes() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const type of Object.keys(cpu.times)) {
      total += cpu.times[type];
    }
    idle += cpu.times.idle;
  }
  return { idle, total, count: cpus.length, model: cpus[0]?.model?.trim() || 'CPU' };
}

function queryNvidiaSmi() {
  return new Promise((resolve) => {
    execFile(
      'nvidia-smi',
      [
        '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw',
        '--format=csv,noheader,nounits',
      ],
      { timeout: 2500, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(null);
          return;
        }
        const firstLine = stdout.trim().split(/\r?\n/)[0];
        if (!firstLine) {
          resolve(null);
          return;
        }
        const parts = firstLine.split(',').map((s) => s.trim());
        if (parts.length < 6) {
          resolve(null);
          return;
        }
        const [name, utilStr, memUsedStr, memTotalStr, tempStr, powerStr] = parts;
        const memUsedMB = parseFloat(memUsedStr) || 0;
        const memTotalMB = parseFloat(memTotalStr) || 0;
        const vramUsedGB = memUsedMB / 1024;
        const vramTotalGB = memTotalMB / 1024;
        const vramPercent = memTotalMB > 0 ? Math.round((memUsedMB / memTotalMB) * 100) : 0;

        resolve({
          available: true,
          name: name || 'NVIDIA GPU',
          utilization: Math.round(parseFloat(utilStr) || 0),
          vramUsedGB: Number(vramUsedGB.toFixed(2)),
          vramTotalGB: Number(vramTotalGB.toFixed(2)),
          vramFreeGB: Number(Math.max(0, vramTotalGB - vramUsedGB).toFixed(2)),
          vramPercent,
          temperature: Number((parseFloat(tempStr) || 0).toFixed(1)),
          powerWatts: Number((parseFloat(powerStr) || 0).toFixed(1)),
        });
      }
    );
  });
}

function parsePrometheusMetric(text, metricName) {
  const regex = new RegExp(`^${metricName}(?:\\{[^}]*\\})?\\s+([0-9.eE+-]+)`, 'm');
  const match = text.match(regex);
  return match ? parseFloat(match[1]) : null;
}

export class SystemMonitor {
  constructor(configStore, llamaRunner) {
    this.configStore = configStore;
    this.llamaRunner = llamaRunner;
    this.timer = null;
    this.prevCpu = getCpuTimes();
    this.lastMetricsTotals = { prompt: 0, predicted: 0, pid: null };
    this.onMetricsCallback = null;
    this.onTokenStatsCallback = null;
  }

  async sampleOnce() {
    const currCpu = getCpuTimes();
    const idleDiff = currCpu.idle - this.prevCpu.idle;
    const totalDiff = currCpu.total - this.prevCpu.total;
    const cpuPercent = totalDiff > 0 ? Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100))) : 0;
    this.prevCpu = currCpu;

    const totalMemBytes = os.totalmem();
    const freeMemBytes = os.freemem();
    const usedMemBytes = totalMemBytes - freeMemBytes;
    const ramTotalGB = Number((totalMemBytes / 1024 ** 3).toFixed(1));
    const ramUsedGB = Number((usedMemBytes / 1024 ** 3).toFixed(1));
    const ramPercent = totalMemBytes > 0 ? Math.round((usedMemBytes / totalMemBytes) * 100) : 0;

    const gpu = (await queryNvidiaSmi()) || {
      available: false,
      name: '未偵測到 NVIDIA GPU',
      utilization: 0,
      vramUsedGB: 0,
      vramTotalGB: 0,
      vramFreeGB: 0,
      vramPercent: 0,
      temperature: 0,
      powerWatts: 0,
    };

    // Also poll llama-server /metrics when running to automatically track tokens & speeds
    await this.#pollLlamaMetrics();

    return {
      timestamp: Date.now(),
      cpu: {
        percent: cpuPercent,
        cores: currCpu.count,
        model: currCpu.model,
      },
      ram: {
        usedGB: ramUsedGB,
        totalGB: ramTotalGB,
        freeGB: Number(Math.max(0, ramTotalGB - ramUsedGB).toFixed(1)),
        percent: ramPercent,
      },
      gpu,
    };
  }

  async #pollLlamaMetrics() {
    const status = this.llamaRunner?.getStatus();
    if (!status || status.state !== 'running' || !status.url) {
      this.lastMetricsTotals = { prompt: 0, predicted: 0, pid: null };
      return;
    }

    if (this.lastMetricsTotals.pid !== status.pid) {
      this.lastMetricsTotals = { prompt: 0, predicted: 0, pid: status.pid };
    }

    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 1200);
      const res = await fetch(`${status.url}/metrics`, { signal: controller.signal });
      clearTimeout(t);
      if (!res.ok) return;

      const text = await res.text();
      const promptTotal = parsePrometheusMetric(text, 'llamacpp:prompt_tokens_total');
      const predictedTotal = parsePrometheusMetric(text, 'llamacpp:tokens_predicted_total');
      const promptTps = parsePrometheusMetric(text, 'llamacpp:prompt_tokens_seconds');
      const predictedTps = parsePrometheusMetric(text, 'llamacpp:predicted_tokens_seconds');

      if (promptTotal !== null || predictedTotal !== null) {
        const nextPrompt = promptTotal ?? this.lastMetricsTotals.prompt;
        const nextPredicted = predictedTotal ?? this.lastMetricsTotals.predicted;

        const deltaPrompt = Math.max(0, nextPrompt - this.lastMetricsTotals.prompt);
        const deltaPredicted = Math.max(0, nextPredicted - this.lastMetricsTotals.predicted);

        this.lastMetricsTotals.prompt = nextPrompt;
        this.lastMetricsTotals.predicted = nextPredicted;

        if (deltaPrompt > 0 || deltaPredicted > 0) {
          const updated = this.configStore.recordTokenUsage({
            inputTokens: deltaPrompt,
            outputTokens: deltaPredicted,
            inputSpeed: promptTps ?? undefined,
            outputSpeed: predictedTps ?? undefined,
            requests: 0,
          });
          if (this.onTokenStatsCallback) {
            this.onTokenStatsCallback(updated);
          }
        }
      }
    } catch {
      // Server may still be loading model or --metrics unavailable
    }
  }

  start(onMetrics, onTokenStats) {
    this.onMetricsCallback = onMetrics;
    this.onTokenStatsCallback = onTokenStats;
    if (this.timer) return;

    const tick = async () => {
      try {
        const data = await this.sampleOnce();
        if (this.onMetricsCallback) this.onMetricsCallback(data);
      } catch {
        // Keep polling even if a single sample fails
      }
    };

    tick();
    this.timer = setInterval(tick, 1500);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
