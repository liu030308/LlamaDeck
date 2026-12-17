import os from 'node:os';
import { execFile } from 'node:child_process';

function scoreInterface(name, address) {
  let score = 0;
  // Prefer private LAN ranges
  if (address.startsWith('192.168.')) score += 100;
  else if (address.startsWith('10.')) score += 80;
  else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(address)) score += 70;
  else if (address.startsWith('169.254.')) score -= 200; // link-local

  // Prefer Wi-Fi / Ethernet over virtual adapters (WSL, Hyper-V, VMware, VirtualBox, Docker, Tailscale/ZeroTier)
  if (/wi-fi|wlan|ethernet|乙太網路|無線網路/i.test(name)) score += 40;
  if (/vEthernet|WSL|VMware|VirtualBox|Hyper-V|Docker|Loopback|Npcap|Bluetooth|Radmin|Hamachi/i.test(name)) {
    score -= 60;
  }
  return score;
}

export function getLanInfo() {
  const raw = os.networkInterfaces();
  const list = [];

  for (const [name, addrs] of Object.entries(raw)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      const isV4 = addr.family === 'IPv4' || addr.family === 4;
      if (!isV4 || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;
      list.push({
        name,
        address: addr.address,
        cidr: addr.cidr || `${addr.address}/24`,
        score: scoreInterface(name, addr.address),
      });
    }
  }

  list.sort((a, b) => b.score - a.score);
  const interfaces = list.map(({ name, address, cidr }) => ({ name, address, cidr }));
  const primaryIp = interfaces[0]?.address || null;

  return {
    primaryIp,
    interfaces,
    hostname: os.hostname(),
  };
}

export function openFirewallPort(port) {
  const safePort = Number(port);
  if (!Number.isInteger(safePort) || safePort < 1 || safePort > 65535) {
    return Promise.reject(new Error('無效的埠口號碼'));
  }

  const ruleName = `LlamaDeck LAN Port ${safePort}`;
  // Delete existing rule with same name first, then add inbound TCP allow rule via UAC elevation
  const psInner = `netsh advfirewall firewall delete rule name="${ruleName}" >$null 2>&1; netsh advfirewall firewall add rule name="${ruleName}" dir=in action=allow protocol=TCP localport=${safePort}`;
  const psOuter = `Start-Process powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile','-NonInteractive','-Command','${psInner.replace(/'/g, "''")}'`;

  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psOuter],
      { windowsHide: true, timeout: 60000 },
      (err) => {
        if (err) {
          reject(new Error('防火牆設定已取消或權限不足'));
        } else {
          resolve({ ok: true, ruleName, port: safePort });
        }
      }
    );
  });
}
