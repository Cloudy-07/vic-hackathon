const TOKEN_KEY = 'unimentor_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export class ApiError extends Error {
  status: number;
  code?: string;
  body?: unknown;

  constructor(message: string, status: number, code?: string, body?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { formData?: FormData } = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {};

  if (!options.formData) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(path, {
    ...options,
    headers: {
      ...headers,
      ...(options.headers as Record<string, string> | undefined),
    },
    body: options.formData ? options.formData : options.body,
  });

  const text = await res.text();
  let json: Record<string, unknown> | null = null;
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    throw new ApiError(
      String(json?.message || json?.error || `Lỗi máy chủ (${res.status})`),
      res.status,
      typeof json?.error === 'string' ? json.error : undefined,
      json
    );
  }

  return json as T;
}
