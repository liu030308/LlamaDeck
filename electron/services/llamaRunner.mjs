import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export class LlamaRunner {
  constructor() {
    this.proc = null;
    this.healthTimer = null;
    this.logs = [];
    this.maxLogs = 1000;
    this.status = {
      state: 'stopped', // 'stopped' | 'starting' | 'running' | 'error'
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
    this.onLog = null;
    this.onStatus = null;
  }

  setCallbacks({ onLog, onStatus }) {
    this.onLog = onLog;
    this.onStatus = onStatus;
  }

  getStatus() {
    return { ...this.status, logs: this.logs.slice(-250) };
  }

  #pushLog(stream, text) {
    const lines = text.split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      const entry = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: Date.now(),
        stream,
        text: line,
      };
      this.logs.push(entry);
      if (this.logs.length > this.maxLogs) {
        this.logs.shift();
      }
      if (this.onLog) this.onLog(entry);
    }
  }

  #updateStatus(partial) {
    this.status = { ...this.status, ...partial };
    if (this.onStatus) this.onStatus({ ...this.status });
  }

  clearLogs() {
    this.logs = [];
  }

  async start(config) {
    if (this.proc) {
      await this.stop();
    }

    const {
      serverPath,
      modelPath,
      host = '127.0.0.1',
      port = 8080,
      gpuLayers = 99,
      ctxSize = 4096,
      threads = 0,
      batchSize = 512,
      parallel = 1,
      flashAttn = true,
      enableMetrics = true,
      apiKey = '',
      extraArgs = '',
    } = config;

    if (!serverPath || !fs.existsSync(serverPath)) {
      const msg = `找不到 llama-server 執行檔：${serverPath || '(未設定)'}`;
      this.#updateStatus({ state: 'error', error: msg });
      throw new Error(msg);
    }

    if (!modelPath || !fs.existsSync(modelPath)) {
      const msg = `找不到 GGUF 模型檔案：${modelPath || '(未設定)'}`;
      this.#updateStatus({ state: 'error', error: msg });
      throw new Error(msg);
    }

    const args = [
      '-m',
      modelPath,
      '--host',
      String(host),
      '--port',
      String(port),
      '-ngl',
      String(gpuLayers),
      '-c',
      String(ctxSize),
      '-b',
      String(batchSize),
      '-np',
      String(parallel),
    ];

    if (Number(threads) > 0) {
      args.push('-t', String(threads));
    }
    if (flashAttn) {
      args.push('-fa');
    }
    if (enableMetrics) {
      args.push('--metrics');
    }
    if (apiKey && apiKey.trim()) {
      args.push('--api-key', apiKey.trim());
    }
    if (extraArgs && extraArgs.trim()) {
      const tokens = extraArgs.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
      for (const tok of tokens) {
        args.push(tok.replace(/^"|"$/g, ''));
      }
    }

    const cwd = path.dirname(serverPath);
    const commandLine = `"${serverPath}" ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`;

    this.logs = [];
    this.#pushLog('system', `[LlamaDeck] 啟動指令: ${commandLine}`);

    const url = `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}`;
    this.#updateStatus({
      state: 'starting',
      pid: null,
      host,
      port: Number(port),
      url,
      modelPath,
      modelName: path.basename(modelPath),
      serverPath,
      startedAt: Date.now(),
      error: null,
      commandLine,
    });

    const child = spawn(serverPath, args, {
      cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.proc = child;
    this.#updateStatus({ pid: child.pid });

    child.stdout.on('data', (chunk) => {
      this.#pushLog('stdout', chunk.toString('utf-8'));
    });

    child.stderr.on('data', (chunk) => {
      const str = chunk.toString('utf-8');
      this.#pushLog('stderr', str);
      if (
        this.status.state === 'starting' &&
        (str.includes('server is listening on') || str.includes('HTTP server listening'))
      ) {
        this.#updateStatus({ state: 'running', error: null });
      }
    });

    child.on('error', (err) => {
      this.#pushLog('system', `[LlamaDeck] 啟動失敗: ${err.message}`);
      this.#stopHealthCheck();
      this.proc = null;
      this.#updateStatus({ state: 'error', pid: null, error: err.message });
    });

    child.on('exit', (code, signal) => {
      this.#pushLog('system', `[LlamaDeck] 行程已結束 (code=${code}, signal=${signal})`);
      this.#stopHealthCheck();
      this.proc = null;
      if (this.status.state !== 'stopped') {
        const isAbnormal = code !== 0 && code !== null;
        this.#updateStatus({
          state: isAbnormal ? 'error' : 'stopped',
          pid: null,
          error: isAbnormal ? `llama-server 異常結束 (Exit Code ${code})` : null,
        });
      }
    });

    this.#startHealthCheck(url);
    return this.getStatus();
  }

  #startHealthCheck(url) {
    this.#stopHealthCheck();
    this.healthTimer = setInterval(async () => {
      if (!this.proc) {
        this.#stopHealthCheck();
        return;
      }
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 1500);
        const res = await fetch(`${url}/health`, { signal: controller.signal });
        clearTimeout(t);
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (data.status === 'ok' && this.status.state !== 'running') {
            this.#updateStatus({ state: 'running', error: null });
            this.#pushLog('system', `[LlamaDeck] 服務就緒：${url}`);
          }
        }
      } catch {
        // Still booting or loading model weights
      }
    }, 1500);
  }

  #stopHealthCheck() {
    if (this.healthTimer) {
      clearInterval(this.healthTimer);
      this.healthTimer = null;
    }
  }

  async stop() {
    this.#stopHealthCheck();
    if (!this.proc) {
      this.#updateStatus({ state: 'stopped', pid: null, error: null });
      return this.getStatus();
    }

    const child = this.proc;
    this.#pushLog('system', '[LlamaDeck] 正在停止 llama-server...');
    this.#updateStatus({ state: 'stopped', pid: null, error: null });

    await new Promise((resolve) => {
      let resolved = false;
      const done = () => {
        if (!resolved) {
          resolved = true;
          resolve();
        }
      };

      child.once('exit', done);
      try {
        child.kill('SIGTERM');
      } catch {
        done();
      }
      setTimeout(() => {
        try {
          if (!child.killed) child.kill('SIGKILL');
        } catch {
          // ignore
        }
        done();
      }, 3000);
    });

    this.proc = null;
    return this.getStatus();
  }
}
