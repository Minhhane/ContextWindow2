let cachedToken: string | null = null;

export async function getSessionToken(forceRefresh = false): Promise<string> {
  if (cachedToken && !forceRefresh) return cachedToken;
  const res = await fetch('/api/session', { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Không lấy được session token (${res.status})`);
  }
  const data = (await res.json()) as { token: string };
  cachedToken = data.token;
  return data.token;
}

export async function apiRequest<T = unknown>(
  url: string,
  options: RequestInit & { auth?: boolean } = {}
): Promise<T> {
  const { auth = false, headers, ...rest } = options;
  const finalHeaders = new Headers(headers || {});
  if (rest.body && !finalHeaders.has('Content-Type')) {
    finalHeaders.set('Content-Type', 'application/json');
  }
  if (auth) {
    const token = await getSessionToken();
    finalHeaders.set('x-dashboard-token', token);
  }
  let res = await fetch(url, { ...rest, headers: finalHeaders });
  if (auth && res.status === 401) {
    // Retry once in case server restarted with a new session token
    const freshToken = await getSessionToken(true);
    finalHeaders.set('x-dashboard-token', freshToken);
    res = await fetch(url, { ...rest, headers: finalHeaders });
  }
  const text = await res.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { error: text };
    }
  }
  if (!res.ok) {
    const msg =
      (json && typeof json === 'object' && 'error' in json && typeof (json as { error: unknown }).error === 'string'
        ? (json as { error: string }).error
        : null) || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return json as T;
}
