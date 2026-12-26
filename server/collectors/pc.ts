import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import si from 'systeminformation';
import type { PcDiskInfo, PcHistoryPoint, PcNetworkInterface, PcSnapshot } from '../../shared/types.js';
import { loadConfig } from '../config.js';
import { detectHibernateEnabled } from '../actions/power.js';

const execFileAsync = promisify(execFile);

const MAX_HISTORY_POINTS = 150; // 5 minutes at 2s intervals
const DISK_REFRESH_MS = 60_000;
const GPU_COUNTER_INTERVAL_MS = 4_000;

interface DiskCache {
  updatedAt: number;
  disks: PcDiskInfo[];
  ssdUsedPct: number | null;
  hddUsedPct: number | null;
}

export class PcCollector {
  private history: PcHistoryPoint[] = [];
  private diskCache: DiskCache = { updatedAt: 0, disks: [], ssdUsedPct: null, hddUsedPct: null };
  private hasNvidiaSmi: boolean | null = null;
  private gpuName: string | null = null;
  private cpuModel = 'CPU';
  private cpuCores = 0;
  private hibernateEnabled = false;
  private initialized = false;

  private lastGpuSampleAt = 0;
  private lastGpuLoadPct: number | null = null;
  private lastGpuTempC: number | null = null;
  private lastGpuSource: PcSnapshot['gpuSource'] = 'none';
  private gpuPolling = false;

  private lastNetCheckAt = 0;
  private internetReachable = true;

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    const [cpuInfo, graphicsInfo, hibernate] = await Promise.all([
      si.cpu().catch(() => null),
      si.graphics().catch(() => null),
      detectHibernateEnabled(),
    ]);

    if (cpuInfo) {
      this.cpuModel = `${cpuInfo.manufacturer || ''} ${cpuInfo.brand || ''}`.trim() || 'CPU';
      this.cpuCores = cpuInfo.cores || 0;
    }

    if (graphicsInfo && graphicsInfo.controllers.length > 0) {
      const realCtrl =
        graphicsInfo.controllers.find(
          (c) => !/virtual|remote|mirror/i.test(c.model || '')
        ) || graphicsInfo.controllers[0];
      this.gpuName = realCtrl?.model || null;
    }

    this.hibernateEnabled = hibernate;

    // Detect nvidia-smi availability once
    try {
      await execFileAsync('nvidia-smi', ['--version'], { timeout: 3000, windowsHide: true });
      this.hasNvidiaSmi = true;
    } catch {
      this.hasNvidiaSmi = false;
    }
  }

  getHibernateEnabled(): boolean {
    return this.hibernateEnabled;
  }

  private async refreshDisks(): Promise<void> {
    const now = Date.now();
    if (now - this.diskCache.updatedAt < DISK_REFRESH_MS && this.diskCache.disks.length > 0) {
      return;
    }

    const disks: PcDiskInfo[] = [];

    if (process.platform === 'win32') {
      try {
        const psScript = `
          $vols = Get-Volume | Where-Object { $_.DriveLetter -and $_.Size -gt 0 }
          $diskMap = @{}
          foreach ($d in Get-PhysicalDisk) {
            $diskMap[$d.DeviceId] = $d.MediaType
          }
          $out = @()
          foreach ($v in $vols) {
            $part = Get-Partition -DriveLetter $v.DriveLetter -ErrorAction SilentlyContinue | Select-Object -First 1
            $mt = 'UNKNOWN'
            if ($part) {
              $dn = [string]$part.DiskNumber
              if ($diskMap.ContainsKey($dn)) {
                $rawMt = [string]$diskMap[$dn]
                if ($rawMt -match 'SSD|NVMe') { $mt = 'SSD' }
                elseif ($rawMt -match 'HDD') { $mt = 'HDD' }
              }
            }
            $out += [PSCustomObject]@{
              mount = "$($v.DriveLetter):"
              label = [string]$v.FileSystemLabel
              mediaType = $mt
              sizeBytes = [int64]$v.Size
              usedBytes = [int64]($v.Size - $v.SizeRemaining)
            }
          }
          $out | ConvertTo-Json -Compress
        `;
        const { stdout } = await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', psScript],
          { timeout: 6000, windowsHide: true }
        );
        const trimmed = stdout.trim();
        if (trimmed) {
          const parsed = JSON.parse(trimmed);
          const list = Array.isArray(parsed) ? parsed : [parsed];
          for (const item of list) {
            const size = Number(item.sizeBytes) || 0;
            const used = Number(item.usedBytes) || 0;
            if (size <= 0) continue;
            disks.push({
              mount: String(item.mount || ''),
              label: String(item.label || ''),
              mediaType:
                item.mediaType === 'SSD' || item.mediaType === 'HDD'
                  ? item.mediaType
                  : 'UNKNOWN',
              sizeBytes: size,
              usedBytes: used,
              usedPct: (used / size) * 100,
            });
          }
        }
      } catch {
        // fallback below
      }
    }

    if (disks.length === 0) {
      const [fsList, layout] = await Promise.all([
        si.fsSize().catch(() => []),
        si.diskLayout().catch(() => []),
      ]);
      const anySsd = layout.some((d) => /ssd|nvme/i.test(d.type || ''));
      const anyHdd = layout.some((d) => /hd/i.test(d.type || ''));
      for (const f of fsList) {
        if (!f.size || f.size <= 0) continue;
        disks.push({
          mount: f.mount,
          label: '',
          mediaType: anySsd && !anyHdd ? 'SSD' : anyHdd && !anySsd ? 'HDD' : 'UNKNOWN',
          sizeBytes: f.size,
          usedBytes: f.used,
          usedPct: f.use,
        });
      }
    }

    const ssdDisks = disks.filter((d) => d.mediaType === 'SSD');
    const hddDisks = disks.filter((d) => d.mediaType === 'HDD');

    const aggregatePct = (arr: PcDiskInfo[]): number | null => {
      if (arr.length === 0) return null;
      const totalSize = arr.reduce((s, d) => s + d.sizeBytes, 0);
      const totalUsed = arr.reduce((s, d) => s + d.usedBytes, 0);
      if (totalSize <= 0) return null;
      return (totalUsed / totalSize) * 100;
    };

    this.diskCache = {
      updatedAt: now,
      disks,
      ssdUsedPct: aggregatePct(ssdDisks) ?? aggregatePct(disks),
      hddUsedPct: hddDisks.length > 0 ? aggregatePct(hddDisks) : null,
    };
  }

  private async pollGpuIfDue(): Promise<void> {
    const now = Date.now();
    if (this.gpuPolling || now - this.lastGpuSampleAt < GPU_COUNTER_INTERVAL_MS) return;
    this.gpuPolling = true;
    this.lastGpuSampleAt = now;

    try {
      if (this.hasNvidiaSmi) {
        const { stdout } = await execFileAsync(
          'nvidia-smi',
          ['--query-gpu=utilization.gpu,temperature.gpu', '--format=csv,noheader,nounits'],
          { timeout: 3000, windowsHide: true }
        );
        const [line] = stdout.trim().split(/\r?\n/);
        if (line) {
          const [utilStr, tempStr] = line.split(',').map((s) => s.trim());
          const util = Number(utilStr);
          const temp = Number(tempStr);
          this.lastGpuLoadPct = Number.isFinite(util) ? util : null;
          this.lastGpuTempC = Number.isFinite(temp) ? temp : null;
          this.lastGpuSource = 'nvidia-smi';
          return;
        }
      }

      if (process.platform === 'win32') {
        const cmd =
          "try { $c = (Get-Counter '\\GPU Engine(*engtype_3D)\\Utilization Percentage' -ErrorAction Stop).CounterSamples | Measure-Object CookedValue -Sum; [Math]::Min(100, [Math]::Round($c.Sum, 1)) } catch { 'ERR' }";
        const { stdout } = await execFileAsync(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', cmd],
          { timeout: 4500, windowsHide: true }
        );
        const trimmed = stdout.trim();
        if (trimmed && trimmed !== 'ERR') {
          const val = Number(trimmed);
          if (Number.isFinite(val)) {
            this.lastGpuLoadPct = Math.min(100, Math.max(0, val));
            this.lastGpuSource = 'windows-counter';
            return;
          }
        }
      }

      // Fallback to systeminformation
      const g = await si.graphics().catch(() => null);
      const ctrl = g?.controllers.find((c) => typeof c.utilizationGpu === 'number');
      if (ctrl && typeof ctrl.utilizationGpu === 'number') {
        this.lastGpuLoadPct = ctrl.utilizationGpu;
        if (typeof ctrl.temperatureGpu === 'number') this.lastGpuTempC = ctrl.temperatureGpu;
        this.lastGpuSource = 'systeminformation';
      } else {
        this.lastGpuLoadPct = null;
        this.lastGpuSource = 'none';
      }
    } catch {
      // Keep last known or null on transient counter hiccup
    } finally {
      this.gpuPolling = false;
    }
  }

  private async readLhmTemps(): Promise<{ cpuTempC: number | null; gpuTempC: number | null; connected: boolean }> {
    const url = loadConfig().lhmUrl;
    if (!url) return { cpuTempC: null, gpuTempC: null, connected: false };
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1200) });
      if (!res.ok) return { cpuTempC: null, gpuTempC: null, connected: false };
      const root = (await res.json()) as unknown;

      let cpuTempC: number | null = null;
      let gpuTempC: number | null = null;

      const walk = (node: unknown, context: string) => {
        if (!node || typeof node !== 'object') return;
        const n = node as { Text?: string; Value?: string; Children?: unknown[] };
        const label = n.Text || '';
        const ctx = `${context} ${label}`;
        if (n.Value && /°C/i.test(n.Value)) {
          const num = parseFloat(n.Value.replace(',', '.'));
          if (Number.isFinite(num) && num > 0 && num < 130) {
            if (cpuTempC === null && /cpu/i.test(ctx) && /(package|core average|tctl|tdie|total)/i.test(label)) {
              cpuTempC = num;
            }
            if (gpuTempC === null && /gpu/i.test(ctx) && /(core|temperature)/i.test(label)) {
              gpuTempC = num;
            }
          }
        }
        if (Array.isArray(n.Children)) {
          for (const child of n.Children) walk(child, ctx);
        }
      };

      walk(root, '');
      return { cpuTempC, gpuTempC, connected: true };
    } catch {
      return { cpuTempC: null, gpuTempC: null, connected: false };
    }
  }

  private async checkInternetIfDue(): Promise<void> {
    const now = Date.now();
    if (now - this.lastNetCheckAt < 60_000) return;
    this.lastNetCheckAt = now;
    try {
      const res = await fetch('https://api.open-meteo.com/v1/forecast?latitude=11.15&longitude=106.6&current=temperature_2m', {
        method: 'HEAD',
        signal: AbortSignal.timeout(3000),
      });
      this.internetReachable = res.ok;
    } catch {
      this.internetReachable = false;
    }
  }

  async collect(): Promise<PcSnapshot> {
    await this.init();

    // Trigger non-blocking slow refreshes
    const [, , lhm] = await Promise.all([
      this.refreshDisks(),
      this.pollGpuIfDue(),
      this.readLhmTemps(),
      this.checkInternetIfDue(),
    ]);

    const [load, mem, netStats, netIfaces, time] = await Promise.all([
      si.currentLoad().catch(() => null),
      si.mem().catch(() => null),
      si.networkStats().catch(() => []),
      si.networkInterfaces().catch(() => []),
      Promise.resolve(si.time()),
    ]);

    const cpuLoadPct = load ? Math.min(100, Math.max(0, load.currentLoad)) : null;
    const ramTotalGb = mem ? mem.total / 1024 ** 3 : null;
    const ramUsedGb = mem ? (mem.total - mem.available) / 1024 ** 3 : null;
    const ramUsedPct =
      mem && mem.total > 0 ? ((mem.total - mem.available) / mem.total) * 100 : null;

    let totalRx = 0;
    let totalTx = 0;
    const statsArr = Array.isArray(netStats) ? netStats : [];
    const statsByIface = new Map(statsArr.map((s) => [s.iface, s]));

    const ifaceArr = Array.isArray(netIfaces) ? netIfaces : [netIfaces];
    const interfaces: PcNetworkInterface[] = ifaceArr
      .filter((n) => n && !n.virtual && (n.ip4 || n.operstate === 'up'))
      .map((n) => {
        const st = statsByIface.get(n.iface);
        const rxKBps = Math.max(0, ((st?.rx_sec ?? 0) || 0) / 1024);
        const txKBps = Math.max(0, ((st?.tx_sec ?? 0) || 0) / 1024);
        totalRx += rxKBps;
        totalTx += txKBps;
        return {
          iface: n.iface,
          ifaceName: n.ifaceName || n.iface,
          ip4: n.ip4 || '',
          mac: n.mac || '',
          type: n.type || '',
          speedMbps: typeof n.speed === 'number' && n.speed > 0 ? n.speed : null,
          operstate: n.operstate || 'unknown',
          rxKBps,
          txKBps,
        };
      });

    if (cpuLoadPct !== null && ramUsedPct !== null) {
      this.history.push({
        ts: Date.now(),
        cpuPct: cpuLoadPct,
        gpuPct: this.lastGpuLoadPct,
        ramPct: ramUsedPct,
        netRxKBps: totalRx,
        netTxKBps: totalTx,
      });
      if (this.history.length > MAX_HISTORY_POINTS) {
        this.history.splice(0, this.history.length - MAX_HISTORY_POINTS);
      }
    }

    return {
      cpuLoadPct,
      cpuTempC: lhm.cpuTempC,
      cpuModel: this.cpuModel,
      cpuCores: this.cpuCores,
      gpuLoadPct: this.lastGpuLoadPct,
      gpuTempC: this.lastGpuTempC ?? lhm.gpuTempC,
      gpuName: this.gpuName,
      gpuSource: this.lastGpuSource,
      ramUsedPct,
      ramUsedGb,
      ramTotalGb,
      ssdUsedPct: this.diskCache.ssdUsedPct,
      hddUsedPct: this.diskCache.hddUsedPct,
      disks: this.diskCache.disks,
      netRxKBps: totalRx,
      netTxKBps: totalTx,
      interfaces,
      uptimeSec: time?.uptime ?? 0,
      history: this.history.slice(),
      lhmConnected: lhm.connected,
      hibernateEnabled: this.hibernateEnabled,
      internetReachable: this.internetReachable,
    };
  }
}
