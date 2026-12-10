import { ProviderError } from './types';

export async function postJson(provider: string, url: string, headers: Record<string, string>, body: unknown, timeoutMs = 20000) {
  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new ProviderError(provider, err instanceof Error ? err.message : 'network error');
  }
  if (!res.ok) throw new ProviderError(provider, `HTTP ${res.status}`, res.status);
  return (await res.json()) as any;
}
