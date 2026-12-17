import os from 'node:os';
import { execFile } from 'node:child_process';

function runExec(cmd, args, timeout = 4000) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout, windowsHide: true }, (err, stdout) => {
      if (err) resolve(null);
      else resolve(stdout?.trim() || '');
    });
  });
}

export async function probeHardware() {
  const cpus = os.cpus();
  const cpuInfo = {
    model: cpus[0]?.model?.trim() || 'Unknown CPU',
    cores: cpus.length,
    speedMHz: cpus[0]?.speed || 0,
    arch: os.arch(),
    platform: `${os.type()} ${os.release()}`,
  };

  const ramTotalGB = Number((os.totalmem() / 1024 ** 3).toFixed(2));
  const ramFreeGB = Number((os.freemem() / 1024 ** 3).toFixed(2));

  // Query NVIDIA GPU details
  const nvidiaRaw = await runExec('nvidia-smi', [
    '--query-gpu=name,driver_version,memory.total,compute_cap,pci.bus_id',
    '--format=csv,noheader,nounits',
  ]);

  let cudaVersion = null;
  const nvidiaSmiHeader = await runExec('nvidia-smi', []);
  if (nvidiaSmiHeader) {
    const m = nvidiaSmiHeader.match(/CUDA Version:\s*([0-9.]+)/i);
    if (m) cudaVersion = m[1];
  }

  const nvidiaGpus = [];
  if (nvidiaRaw) {
    for (const line of nvidiaRaw.split(/\r?\n/)) {
      const parts = line.split(',').map((s) => s.trim());
      if (parts.length >= 4) {
        nvidiaGpus.push({
          vendor: 'NVIDIA',
          name: parts[0],
          driverVersion: parts[1],
          vramGB: Number(((parseFloat(parts[2]) || 0) / 1024).toFixed(2)),
          computeCap: parts[3],
          cudaVersion,
        });
      }
    }
  }

  // Query all Windows Video Controllers for Intel / AMD visibility
  const wmiRaw = await runExec(
    'powershell.exe',
    [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      'Get-CimInstance Win32_VideoController | Select-Object Name, DriverVersion, AdapterRAM | ConvertTo-Json -Compress',
    ],
    5000
  );

  let allAdapters = [];
  if (wmiRaw) {
    try {
      const parsed = JSON.parse(wmiRaw);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      allAdapters = list
        .filter((a) => a && a.Name && !/Virtual|DisplayLink|Basic Render/i.test(a.Name))
        .map((a) => ({
          name: a.Name,
          driverVersion: a.DriverVersion || '-',
          vramGB: a.AdapterRAM ? Number((Number(a.AdapterRAM) / 1024 ** 3).toFixed(2)) : 0,
        }));
    } catch {
      // ignore JSON parse issues
    }
  }

  const vulkanCheck = await runExec('where.exe', ['vulkan-1.dll']);
  const vulkanAvailable = Boolean(vulkanCheck) || allAdapters.length > 0;

  let recommendedBackend = 'CPU';
  let recommendationReason = '未偵測到獨立顯示卡，建議使用 CPU (AVX2) 版本。';
  if (nvidiaGpus.length > 0) {
    recommendedBackend = 'CUDA';
    recommendationReason = `偵測到 ${nvidiaGpus[0].name} (${nvidiaGpus[0].vramGB} GB VRAM${cudaVersion ? `, CUDA ${cudaVersion}` : ''})，建議下載 llama.cpp CUDA 或 Vulkan 版本以獲得最佳推論速度。`;
  } else if (vulkanAvailable) {
    recommendedBackend = 'Vulkan';
    recommendationReason = '偵測到支援顯示卡，建議使用 Vulkan 版本進行 GPU 加速。';
  }

  return {
    cpu: cpuInfo,
    ram: {
      totalGB: ramTotalGB,
      freeGB: ramFreeGB,
      usedGB: Number((ramTotalGB - ramFreeGB).toFixed(2)),
    },
    nvidiaGpus,
    allAdapters,
    cuda: {
      available: nvidiaGpus.length > 0,
      version: cudaVersion,
    },
    vulkan: {
      available: vulkanAvailable,
    },
    recommendedBackend,
    recommendationReason,
  };
}
