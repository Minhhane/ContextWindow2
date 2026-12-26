import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';

const sessionToken = crypto.randomBytes(32).toString('hex');

export function getSessionToken(): string {
  return sessionToken;
}

const ALLOWED_HOSTS = new Set([
  '127.0.0.1:4173',
  'localhost:4173',
  '127.0.0.1:4174',
  'localhost:4174',
  '127.0.0.1',
  'localhost',
]);

const ALLOWED_ORIGINS = new Set([
  'http://127.0.0.1:4173',
  'http://localhost:4173',
  'http://127.0.0.1:4174',
  'http://localhost:4174',
]);

export function isAllowedHost(hostHeader: string | undefined): boolean {
  if (!hostHeader) return false;
  return ALLOWED_HOSTS.has(hostHeader.trim().toLowerCase());
}

export function isAllowedOrigin(originHeader: string | undefined): boolean {
  // Non-browser curl/same-origin GETs may omit Origin
  if (!originHeader) return true;
  return ALLOWED_ORIGINS.has(originHeader.trim().toLowerCase());
}

export function requireSessionToken(
  req: FastifyRequest,
  reply: FastifyReply,
  done: () => void
): void {
  const provided = req.headers['x-dashboard-token'];
  if (typeof provided !== 'string' || provided.length !== sessionToken.length) {
    void reply.code(401).send({ error: 'Token phiên không hợp lệ hoặc bị thiếu' });
    return;
  }
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(sessionToken, 'utf8');
  if (!crypto.timingSafeEqual(a, b)) {
    void reply.code(401).send({ error: 'Token phiên không hợp lệ' });
    return;
  }
  done();
}

export function maskSecret(value: string | undefined | null): string | null {
  if (!value || !value.trim()) return null;
  const s = value.trim();
  if (s.length <= 8) return '••••';
  if (s.startsWith('http://') || s.startsWith('https://')) {
    try {
      const u = new URL(s);
      return `${u.origin}/…${s.slice(-6)}`;
    } catch {
      return `…${s.slice(-6)}`;
    }
  }
  const prefix = s.includes('-') ? `${s.split('-')[0]}-` : s.slice(0, 3);
  return `${prefix}…${s.slice(-4)}`;
}

const SENSITIVE_KEY_RE = /(email|token|csrf|secret|password|apikey|api_key|authorization|jwt|cookie|icalurl|user_id|userid|account)/i;

export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[MAX_DEPTH]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.length > 40 && /^[A-Za-z0-9._-]{40,}$/.test(value)) {
      return `[REDACTED_LEN_${value.length}]`;
    }
    return value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]');
  }
  if (typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_RE.test(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = redactSensitive(v, depth + 1);
    }
  }
  return out;
}
