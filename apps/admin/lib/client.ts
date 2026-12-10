export class ApiError extends Error {
  constructor(public status: number, message: string, public details?: unknown) { super(message); }
}

export async function call<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(`/api/bff/${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-requested-with': 'maria-admin' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data?.error?.message ?? data?.error ?? 'Error', data?.error?.details);
  return data as T;
}
