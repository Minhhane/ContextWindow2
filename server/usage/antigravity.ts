import { execFile } from 'node:child_process';
import http from 'node:http';
import https from 'node:https';
import { promisify } from 'node:util';
import type { ProviderUsage, UsageGroup, UsageWindow } from '../../shared/types.js';

const execFileAsync = promisify(execFile);

interface DiscoveredEndpoint {
  pid: number;
  port: number;
  protocol: 'https' | 'http';
  csrfToken: string;
}

const KNOWN_BUCKET_LABELS: Record<string, string> = {
  'gemini-weekly': 'Weekly limit',
  'gemini-5h': '5h limit',
  '3p-weekly': 'Weekly limit',
  '3p-5h': '5h limit',
};

function normalizeWindowLabel(bucketId: string, rawDisplay?: string, windowStr?: string): string {
  const idLower = bucketId.toLowerCase();
  if (KNOWN_BUCKET_LABELS[idLower]) return KNOWN_BUCKET_LABELS[idLower];
  if (rawDisplay) {
    if (/five\s*hour|5\s*h/i.test(rawDisplay)) return '5h limit';
    if (/week/i.test(rawDisplay)) return 'Weekly limit';
    return rawDisplay;
  }
  if (windowStr) {
    if (/5h/i.test(windowStr)) return '5h limit';
    if (/week|604800/i.test(windowStr)) return 'Weekly limit';
    return windowStr;
  }
  return bucketId || 'Limit';
}

function parseFractionToPct(bucket: Record<string, unknown>): number | null {
  const rawFrac =
    bucket.remainingFraction ?? bucket.remaining_fraction ?? bucket.fractionRemaining;
  if (typeof rawFrac === 'number' && Number.isFinite(rawFrac)) {
    const pct = rawFrac <= 1 ? rawFrac * 100 : rawFrac;
    return Math.min(100, Math.max(0, Math.round(pct)));
  }
  // Proto3 JSON omits remainingFraction when it is literally 0 if resetTime is present
  const hasReset = Boolean(bucket.resetTime ?? bucket.reset_time);
  const rawUsed = bucket.usedFraction ?? bucket.used_fraction;
  if (typeof rawUsed === 'number' && Number.isFinite(rawUsed)) {
    const pct = (1 - (rawUsed <= 1 ? rawUsed : rawUsed / 100)) * 100;
    return Math.min(100, Math.max(0, Math.round(pct)));
  }
  if (hasReset && rawFrac === undefined) {
    return 0;
  }
  return null;
}

/**
 * Pure parser for Antigravity RetrieveUserQuotaSummary response.
 * Defensive against both `{ groups: [...] }` and `{ response: { groups: [...] } }`,
 * camelCase & snake_case, and preserves ALL unknown buckets (never drops them).
 */
export function parseAntigravityResponse(raw: unknown): UsageGroup[] {
  if (!raw || typeof raw !== 'object') return [];
  const root = raw as Record<string, unknown>;
  const container =
    root.response && typeof root.response === 'object'
      ? (root.response as Record<string, unknown>)
      : root;

  const rawGroups = container.groups ?? container.quotaGroups ?? container.quota_groups;
  if (!Array.isArray(rawGroups)) return [];

  const groups: UsageGroup[] = [];

  rawGroups.forEach((gItem, gIdx) => {
    if (!gItem || typeof gItem !== 'object') return;
    const g = gItem as Record<string, unknown>;
    const displayName = String(
      g.displayName ?? g.display_name ?? g.name ?? `Group ${gIdx + 1}`
    );
    const description = typeof g.description === 'string' ? g.description : undefined;
    const rawBuckets = Array.isArray(g.buckets) ? g.buckets : [];

    const windows: UsageWindow[] = [];
    rawBuckets.forEach((bItem, bIdx) => {
      if (!bItem || typeof bItem !== 'object') return;
      const b = bItem as Record<string, unknown>;
      const bucketId = String(b.bucketId ?? b.bucket_id ?? b.id ?? `${displayName}-${bIdx}`);
      const windowStr = typeof b.window === 'string' ? b.window : undefined;
      const label = normalizeWindowLabel(
        bucketId,
        typeof (b.displayName ?? b.display_name) === 'string'
          ? String(b.displayName ?? b.display_name)
          : undefined,
        windowStr
      );
      const resetRaw = b.resetTime ?? b.reset_time;
      const resetAt =
        typeof resetRaw === 'string' && !Number.isNaN(new Date(resetRaw).getTime())
          ? new Date(resetRaw).toISOString()
          : undefined;

      windows.push({
        id: bucketId,
        label,
        remainingPct: parseFractionToPct(b),
        resetAt,
        source: 'live',
      });
    });

    if (windows.length > 0) {
      groups.push({
        id: String(g.id ?? g.groupId ?? g.group_id ?? displayName.toLowerCase().replace(/\s+/g, '-')),
        displayName,
        description,
        windows,
      });
    }
  });

  return groups;
}

function postLocalJson(
  protocol: 'https' | 'http',
  port: number,
  pathName: string,
  csrfToken: string,
  timeoutMs = 3000
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const payload = '{}';
    const mod = protocol === 'https' ? https : http;
    const req = mod.request(
      {
        hostname: '127.0.0.1',
        port,
        path: pathName,
        method: 'POST',
        timeout: timeoutMs,
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          'X-Codeium-Csrf-Token': csrfToken,
          'Connect-Protocol-Version': '1',
        },
        // Request-scoped self-signed cert bypass ONLY for local Antigravity loopback
        ...(protocol === 'https' ? { rejectUnauthorized: false } : {}),
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(Buffer.from(c)));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('timeout'));
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function discoverCandidates(): Promise<Array<{ pid: number; ports: number[]; csrfToken: string }>> {
  if (process.platform !== 'win32') return [];
  try {
    const psScript = `
      $procs = Get-CimInstance Win32_Process | Where-Object {
        $_.Name -match 'language_server' -and $_.CommandLine -match '--csrf_token'
      }
      $out = @()
      foreach ($p in $procs) {
        $m = [regex]::Match($p.CommandLine, '--csrf_token[=\\s]+("[^"]+"|\\S+)')
        if (-not $m.Success) { continue }
        $tok = $m.Groups[1].Value.Trim('"')
        $ports = @(Get-NetTCPConnection -OwningProcess $p.ProcessId -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty LocalPort -Unique)
        if ($ports.Count -eq 0) {
          $nsLines = netstat -ano -p TCP 2>$null | Select-String "LISTENING\\s+$($p.ProcessId)$"
          $ports = @($nsLines | ForEach-Object {
            $mPort = [regex]::Match($_.Line, ':(\\d+)\\s+')
            if ($mPort.Success) { [int]$mPort.Groups[1].Value }
          } | Select-Object -Unique)
        }
        $isAg = [bool]($p.CommandLine -match 'antigravity|\\.gemini')
        $out += [PSCustomObject]@{
          pid = [int]$p.ProcessId
          isAg = $isAg
          csrfToken = $tok
          ports = $ports
        }
      }
      $out | Sort-Object -Property isAg -Descending | ConvertTo-Json -Compress
    `;
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', psScript],
      { timeout: 6000, windowsHide: true }
    );
    const trimmed = stdout.trim();
    if (!trimmed) return [];
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    return list
      .filter((x) => x && typeof x.csrfToken === 'string' && Array.isArray(x.ports))
      .map((x) => ({
        pid: Number(x.pid),
        csrfToken: String(x.csrfToken),
        ports: (x.ports as unknown[]).map(Number).filter((n) => Number.isFinite(n) && n > 0),
      }));
  } catch {
    return [];
  }
}

const QUOTA_RPC_PATH = '/exa.language_server_pb.LanguageServerService/RetrieveUserQuotaSummary';
const USER_STATUS_RPC_PATH = '/exa.language_server_pb.LanguageServerService/GetUserStatus';

function parseUserStatusFallback(raw: unknown): UsageGroup[] {
  if (!raw || typeof raw !== 'object') return [];
  const root = raw as Record<string, unknown>;
  const userStatus =
    root.userStatus && typeof root.userStatus === 'object'
      ? (root.userStatus as Record<string, unknown>)
      : root;
  const cascade =
    userStatus.cascadeModelConfigData && typeof userStatus.cascadeModelConfigData === 'object'
      ? (userStatus.cascadeModelConfigData as Record<string, unknown>)
      : null;
  const configs = Array.isArray(cascade?.clientModelConfigs) ? cascade.clientModelConfigs : [];
  if (configs.length === 0) return [];

  const windows: UsageWindow[] = [];
  configs.forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const c = item as Record<string, unknown>;
    const q = c.quotaInfo && typeof c.quotaInfo === 'object' ? (c.quotaInfo as Record<string, unknown>) : null;
    if (!q) return;
    const label = String(c.label ?? c.modelOrAlias ?? `Model ${idx + 1}`);
    const resetRaw = q.resetTime ?? q.reset_time;
    const resetAt =
      typeof resetRaw === 'string' && !Number.isNaN(new Date(resetRaw).getTime())
        ? new Date(resetRaw).toISOString()
        : undefined;
    windows.push({
      id: `status-${idx}-${label.toLowerCase().replace(/\s+/g, '-')}`,
      label,
      remainingPct: parseFractionToPct(q),
      resetAt,
      source: 'live',
    });
  });

  if (windows.length === 0) return [];
  return [
    {
      id: 'antigravity-models',
      displayName: 'Antigravity Models',
      windows,
    },
  ];
}

export class AntigravityCollector {
  private cachedEndpoint: DiscoveredEndpoint | null = null;
  private lastGood: ProviderUsage | null = null;

  private async tryEndpoint(ep: DiscoveredEndpoint): Promise<UsageGroup[] | null> {
    try {
      const res = await postLocalJson(ep.protocol, ep.port, QUOTA_RPC_PATH, ep.csrfToken, 3000);
      if (res.status === 200 && res.body) {
        const json = JSON.parse(res.body);
        const groups = parseAntigravityResponse(json);
        if (groups.length > 0) return groups;
      }
      // Fallback to GetUserStatus ONLY when RetrieveUserQuotaSummary returns 404 or 501
      if (res.status === 404 || res.status === 501) {
        const fallback = await postLocalJson(ep.protocol, ep.port, USER_STATUS_RPC_PATH, ep.csrfToken, 3000);
        if (fallback.status === 200 && fallback.body) {
          const json = JSON.parse(fallback.body);
          const groups = parseUserStatusFallback(json);
          if (groups.length > 0) return groups;
        }
      }
      return null;
    } catch {
      return null;
    }
  }

  async collect(): Promise<ProviderUsage> {
    const nowIso = new Date().toISOString();

    // 1. Try cached endpoint first
    if (this.cachedEndpoint) {
      const groups = await this.tryEndpoint(this.cachedEndpoint);
      if (groups) {
        const usage: ProviderUsage = {
          id: 'antigravity',
          type: 'antigravity',
          name: 'Antigravity',
          source: 'live',
          groups,
          windows: groups.flatMap((g) => g.windows),
          updatedAt: nowIso,
          status: 'ok',
        };
        this.lastGood = usage;
        return usage;
      }
      this.cachedEndpoint = null;
    }

    // 2. Discover local language_server process with --csrf_token
    const candidates = await discoverCandidates();
    for (const c of candidates) {
      for (const port of c.ports) {
        for (const protocol of ['https', 'http'] as const) {
          const ep: DiscoveredEndpoint = { pid: c.pid, port, protocol, csrfToken: c.csrfToken };
          const groups = await this.tryEndpoint(ep);
          if (groups) {
            this.cachedEndpoint = ep;
            const usage: ProviderUsage = {
              id: 'antigravity',
              type: 'antigravity',
              name: 'Antigravity',
              source: 'live',
              groups,
              windows: groups.flatMap((g) => g.windows),
              updatedAt: nowIso,
              status: 'ok',
            };
            this.lastGood = usage;
            return usage;
          }
        }
      }
    }

    // 3. Antigravity closed / unavailable — keep last RAM snapshot with stale message
    if (this.lastGood) {
      return {
        ...this.lastGood,
        status: 'stale',
        staleReason: 'Mở Antigravity để cập nhật',
      };
    }

    return {
      id: 'antigravity',
      type: 'antigravity',
      name: 'Antigravity',
      source: 'live',
      groups: [],
      windows: [],
      updatedAt: nowIso,
      status: 'stale',
      staleReason: 'Mở Antigravity để cập nhật',
    };
  }
}
