import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { ShutdownStatus } from '../../shared/types.js';

const execFileAsync = promisify(execFile);

export type PowerAction = 'lock' | 'sleep' | 'shutdown' | 'cancelShutdown';

// Strictly fixed allowlisted commands — NEVER accepts command strings from client.
const COMMAND_MAP: Record<PowerAction, { bin: string; args: string[] }> = {
  lock: { bin: 'rundll32.exe', args: ['user32.dll,LockWorkStation'] },
  sleep: { bin: 'rundll32.exe', args: ['powrprof.dll,SetSuspendState', '0,1,0'] },
  shutdown: { bin: 'shutdown.exe', args: ['/s', '/t', '15'] },
  cancelShutdown: { bin: 'shutdown.exe', args: ['/a'] },
};

let shutdownInterval: NodeJS.Timeout | null = null;
let shutdownState: ShutdownStatus = { active: false, remainingSec: 0 };

export function getShutdownStatus(): ShutdownStatus {
  return { ...shutdownState };
}

export async function executePowerAction(
  action: PowerAction,
  enabled: boolean,
  onStatusChange: (status: ShutdownStatus) => void
): Promise<ShutdownStatus> {
  if (!enabled && action !== 'cancelShutdown') {
    throw new Error('Nút nguồn đang bị tắt trong Settings');
  }
  const spec = COMMAND_MAP[action];
  if (!spec) {
    throw new Error('Hành động nguồn không hợp lệ');
  }

  await execFileAsync(spec.bin, spec.args, { timeout: 5000, windowsHide: true });

  if (action === 'shutdown') {
    if (shutdownInterval) clearInterval(shutdownInterval);
    shutdownState = { active: true, remainingSec: 15 };
    onStatusChange(getShutdownStatus());
    shutdownInterval = setInterval(() => {
      shutdownState.remainingSec = Math.max(0, shutdownState.remainingSec - 1);
      if (shutdownState.remainingSec === 0) {
        if (shutdownInterval) {
          clearInterval(shutdownInterval);
          shutdownInterval = null;
        }
        shutdownState.active = false;
      }
      onStatusChange(getShutdownStatus());
    }, 1000);
  } else if (action === 'cancelShutdown') {
    if (shutdownInterval) {
      clearInterval(shutdownInterval);
      shutdownInterval = null;
    }
    shutdownState = { active: false, remainingSec: 0 };
    onStatusChange(getShutdownStatus());
  }

  return getShutdownStatus();
}

export async function detectHibernateEnabled(): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync('powercfg.exe', ['/a'], {
      timeout: 4000,
      windowsHide: true,
    });
    // Look for Hibernate appearing before "not available" section
    const [availableSection] = stdout.split(/not available|không khả dụng/i);
    return /hibernate/i.test(availableSection || '');
  } catch {
    return false;
  }
}
