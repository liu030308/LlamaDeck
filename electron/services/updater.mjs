import path from 'node:path';
import { app } from 'electron';

function parseSemver(ver) {
  const cleaned = String(ver || '0.0.0').replace(/^v/i, '').split('-')[0];
  const parts = cleaned.split('.').map((n) => parseInt(n, 10) || 0);
  return [parts[0] || 0, parts[1] || 0, parts[2] || 0];
}

export function isNewerVersion(latest, current) {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  for (let i = 0; i < 3; i++) {
    if (a[i] > b[i]) return true;
    if (a[i] < b[i]) return false;
  }
  return false;
}

export async function checkForUpdates({ currentVersion, repo = 'liu030308/LlamaDeck' }) {
  const cleanRepo = String(repo || 'liu030308/LlamaDeck').trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
  const apiUrl = `https://api.github.com/repos/${cleanRepo}/releases/latest`;

  try {
    const res = await fetch(apiUrl, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': `LlamaDeck/${currentVersion}`,
      },
    });

    if (res.status === 404) {
      return {
        status: 'no-release',
        currentVersion,
        latestVersion: currentVersion,
        repo: cleanRepo,
        htmlUrl: `https://github.com/${cleanRepo}/releases`,
        message: 'GitHub 倉庫尚未發布正式 Release 版本',
      };
    }

    if (!res.ok) {
      throw new Error(`GitHub API 回應錯誤 (HTTP ${res.status})`);
    }

    const rel = await res.json();
    const latestTag = rel.tag_name || rel.name || currentVersion;
    const latestClean = latestTag.replace(/^v/i, '');
    const hasUpdate = isNewerVersion(latestClean, currentVersion);

    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const portableAsset =
      assets.find((a) => /portable.*\.exe$/i.test(a.name)) ||
      assets.find((a) => /\.exe$/i.test(a.name)) ||
      null;

    return {
      status: hasUpdate ? 'update-available' : 'up-to-date',
      currentVersion,
      latestVersion: latestClean,
      tagName: latestTag,
      releaseName: rel.name || latestTag,
      releaseNotes: rel.body || '',
      publishedAt: rel.published_at || '',
      repo: cleanRepo,
      htmlUrl: rel.html_url || `https://github.com/${cleanRepo}/releases`,
      downloadAsset: portableAsset
        ? {
            name: portableAsset.name,
            size: portableAsset.size || 0,
            downloadUrl: portableAsset.browser_download_url,
          }
        : null,
    };
  } catch (err) {
    return {
      status: 'error',
      currentVersion,
      latestVersion: currentVersion,
      repo: cleanRepo,
      htmlUrl: `https://github.com/${cleanRepo}/releases`,
      message: err instanceof Error ? err.message : '檢查更新失敗',
    };
  }
}

export function getUpdateDownloadDir() {
  // When running as electron-builder Portable exe, place the new version right next to the current .exe
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    return process.env.PORTABLE_EXECUTABLE_DIR;
  }
  return app.getPath('downloads');
}

export function getUpdateDestPath(assetName) {
  return path.join(getUpdateDownloadDir(), assetName);
}
