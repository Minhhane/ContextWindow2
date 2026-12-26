import type { WsMessage } from '@shared/types';
import { useDashboardStore } from '@/store/dashboardStore';

let socket: WebSocket | null = null;
let retryTimer: number | null = null;
let attempt = 0;
let closedManually = false;

export function startDashboardWs(): () => void {
  closedManually = false;
  const store = useDashboardStore.getState();

  const connect = () => {
    if (closedManually) return;
    store.setWsStatus(attempt === 0 ? 'connecting' : 'disconnected');

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws`;

    const ws = new WebSocket(wsUrl);
    socket = ws;

    ws.onopen = () => {
      attempt = 0;
      useDashboardStore.getState().setWsStatus('connected');
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as WsMessage;
        const s = useDashboardStore.getState();
        if (msg.event === 'snapshot') {
          s.applySnapshot(msg.topics, msg.shutdown, msg.alerts);
        } else if (msg.event === 'update') {
          s.applyEnvelope(msg.envelope);
        } else if (msg.event === 'alerts') {
          s.setAlerts(msg.alerts);
        } else if (msg.event === 'shutdown_status') {
          s.setShutdown(msg.shutdown);
        } else if (msg.event === 'scene_effect') {
          if (msg.effect === 'expand_youtube') s.setYtExpanded(true);
          if (msg.effect === 'collapse_youtube') s.setYtExpanded(false);
        }
      } catch {
        // ignore malformed packet
      }
    };

    ws.onclose = () => {
      if (closedManually) return;
      useDashboardStore.getState().setWsStatus('disconnected');
      const delayMs = Math.min(30000, 1000 * 2 ** attempt);
      attempt += 1;
      retryTimer = window.setTimeout(connect, delayMs);
    };

    ws.onerror = () => {
      ws.close();
    };
  };

  connect();

  return () => {
    closedManually = true;
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer);
      retryTimer = null;
    }
    socket?.close();
    socket = null;
  };
}
