import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { execFile } from 'node:child_process';

function expandZipWindows(zipPath, destDir) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(destDir, { recursive: true });
    execFile(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-Command',
        `Expand-Archive -LiteralPath '${zipPath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
      ],
      { windowsHide: true, timeout: 180000 },
      (err, _stdout, stderr) => {
        if (err) {
          reject(new Error(stderr?.trim() || err.message));
        } else {
          resolve();
        }
      }
    );
  });
}

function findLlamaServerExe(dir) {
  if (!fs.existsSync(dir)) return null;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase() === 'llama-server.exe') {
      return full;
    }
    if (entry.isDirectory()) {
      const nested = findLlamaServerExe(full);
      if (nested) return nested;
    }
  }
  return null;
}

export class DownloadManager {
  constructor() {
    this.activeDownloads = new Map(); // id -> { abortController, destPath }
  }

  async downloadFile({ id, url, destPath, onProgress }) {
    const dir = path.dirname(destPath);
    fs.mkdirSync(dir, { recursive: true });

    const tmpPath = `${destPath}.downloading`;
    const abortController = new AbortController();
    this.activeDownloads.set(id, { abortController, tmpPath });

    try {
      const res = await fetch(url, {
        signal: abortController.signal,
        redirect: 'follow',
        headers: {
          'User-Agent': 'LlamaDeck/1.0',
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      const totalBytes = Number(res.headers.get('content-length')) || 0;
      let downloadedBytes = 0;
      let lastEmit = 0;
      let lastBytes = 0;
      let lastTime = Date.now();

      const fileStream = fs.createWriteStream(tmpPath);
      const nodeStream = Readable.fromWeb(res.body);

      await new Promise((resolve, reject) => {
        nodeStream.on('data', (chunk) => {
          downloadedBytes += chunk.length;
          const now = Date.now();
          if (now - lastEmit >= 250) {
            const elapsedSec = Math.max(0.05, (now - lastTime) / 1000);
            const speedBps = (downloadedBytes - lastBytes) / elapsedSec;
            lastBytes = downloadedBytes;
            lastTime = now;
            lastEmit = now;

            const percent = totalBytes > 0 ? Math.min(100, (downloadedBytes / totalBytes) * 100) : 0;
            if (onProgress) {
              onProgress({
                id,
                status: 'downloading',
                downloadedBytes,
                totalBytes,
                percent: Number(percent.toFixed(1)),
                speedBps,
              });
            }
          }
        });

        nodeStream.on('error', reject);
        fileStream.on('error', reject);
        fileStream.on('finish', resolve);
        nodeStream.pipe(fileStream);
      });

      if (fs.existsSync(destPath)) {
        fs.unlinkSync(destPath);
      }
      fs.renameSync(tmpPath, destPath);

      if (onProgress) {
        onProgress({
          id,
          status: 'completed',
          downloadedBytes: totalBytes || downloadedBytes,
          totalBytes: totalBytes || downloadedBytes,
          percent: 100,
          speedBps: 0,
          destPath,
        });
      }

      return { destPath };
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
      const cancelled = abortController.signal.aborted;
      if (onProgress) {
        onProgress({
          id,
          status: cancelled ? 'cancelled' : 'error',
          error: cancelled ? '已取消下載' : err.message,
        });
      }
      throw err;
    } finally {
      this.activeDownloads.delete(id);
    }
  }

  cancel(id) {
    const active = this.activeDownloads.get(id);
    if (active) {
      active.abortController.abort();
      return true;
    }
    return false;
  }

  async fetchLlamaReleases() {
    const res = await fetch('https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=8', {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'LlamaDeck/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`無法取得 GitHub Releases (HTTP ${res.status})`);
    }
    const releases = await res.json();
    return releases.map((rel) => {
      const winAssets = (rel.assets || [])
        .filter((a) => /win.*\.zip$/i.test(a.name) && !/cudart/i.test(a.name))
        .map((a) => {
          let backend = 'CPU';
          if (/cuda/i.test(a.name)) backend = 'CUDA';
          else if (/vulkan/i.test(a.name)) backend = 'Vulkan';
          else if (/hip|rocm/i.test(a.name)) backend = 'ROCm';
          else if (/sycl/i.test(a.name)) backend = 'SYCL';
          else if (/opencl/i.test(a.name)) backend = 'OpenCL';
          return {
            name: a.name,
            size: a.size,
            downloadUrl: a.browser_download_url,
            backend,
          };
        });

      return {
        tagName: rel.tag_name,
        name: rel.name || rel.tag_name,
        publishedAt: rel.published_at,
        htmlUrl: rel.html_url,
        assets: winAssets,
      };
    });
  }

  async downloadAndExtractEngine({ id, tagName, assetName, downloadUrl, enginesDir, onProgress }) {
    const folderName = `${tagName}-${assetName.replace(/\.zip$/i, '')}`;
    const targetDir = path.join(enginesDir, folderName);
    const zipPath = path.join(enginesDir, `${folderName}.zip`);

    await this.downloadFile({
      id,
      url: downloadUrl,
      destPath: zipPath,
      onProgress: (p) => {
        if (p.status === 'completed') {
          if (onProgress) onProgress({ ...p, status: 'extracting', percent: 100 });
        } else if (onProgress) {
          onProgress(p);
        }
      },
    });

    await expandZipWindows(zipPath, targetDir);
    try {
      fs.unlinkSync(zipPath);
    } catch {
      // ignore
    }

    const serverPath = findLlamaServerExe(targetDir);
    if (!serverPath) {
      throw new Error('解壓縮完成，但找不到 llama-server.exe');
    }

    if (onProgress) {
      onProgress({
        id,
        status: 'completed',
        percent: 100,
        serverPath,
        engineName: folderName,
      });
    }

    return { serverPath, engineName: folderName, targetDir };
  }

  listInstalledEngines(enginesDir) {
    if (!enginesDir || !fs.existsSync(enginesDir)) return [];
    const results = [];
    const entries = fs.readdirSync(enginesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const dirPath = path.join(enginesDir, entry.name);
      const serverPath = findLlamaServerExe(dirPath);
      if (serverPath) {
        const stat = fs.statSync(serverPath);
        let backend = 'CPU';
        if (/cuda/i.test(entry.name)) backend = 'CUDA';
        else if (/vulkan/i.test(entry.name)) backend = 'Vulkan';
        else if (/rocm|hip/i.test(entry.name)) backend = 'ROCm';

        results.push({
          name: entry.name,
          backend,
          serverPath,
          dirPath,
          installedAt: stat.mtimeMs,
        });
      }
    }
    return results.sort((a, b) => b.installedAt - a.installedAt);
  }

  async searchHuggingFace({ query = '', endpoint = 'https://huggingface.co', limit = 20 }) {
    const base = endpoint.replace(/\/$/, '');
    const q = encodeURIComponent(query.trim());
    const url = `${base}/api/models?filter=gguf&sort=downloads&direction=-1&limit=${limit}${q ? `&search=${q}` : ''}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'LlamaDeck/1.0' },
    });
    if (!res.ok) {
      throw new Error(`HuggingFace 搜尋失敗 (HTTP ${res.status})`);
    }
    const items = await res.json();
    return items.map((m) => ({
      id: m.id,
      author: m.id.split('/')[0] || '',
      name: m.id.split('/')[1] || m.id,
      downloads: m.downloads || 0,
      likes: m.likes || 0,
      lastModified: m.lastModified || '',
      tags: (m.tags || []).slice(0, 6),
    }));
  }

  async getHfModelFiles({ repoId, endpoint = 'https://huggingface.co' }) {
    const base = endpoint.replace(/\/$/, '');
    const url = `${base}/api/models/${repoId}/tree/main?recursive=true`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'LlamaDeck/1.0' },
    });
    if (!res.ok) {
      throw new Error(`無法讀取模型檔案清單 (HTTP ${res.status})`);
    }
    const items = await res.json();
    return items
      .filter((f) => f.type === 'file' && /\.gguf$/i.test(f.path))
      .map((f) => ({
        path: f.path,
        filename: path.basename(f.path),
        size: f.size || f.lfs?.size || 0,
        downloadUrl: `${base}/${repoId}/resolve/main/${f.path}?download=true`,
      }))
      .sort((a, b) => a.size - b.size);
  }
}
