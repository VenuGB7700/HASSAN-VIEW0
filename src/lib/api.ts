let memoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export interface ApiError extends Error {
  status?: number;
  data?: Record<string, unknown>;
}

function buildHeaders(extra?: HeadersInit, isJson = true): Headers {
  const headers = new Headers(extra);
  headers.set('X-Requested-With', 'hassan-view');
  if (isJson && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  return headers;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(path, {
    ...options,
    credentials: 'include',
    headers: buildHeaders(options.headers, !isFormData && Boolean(options.body)),
  });

  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? ((await response.json()) as Record<string, unknown>)
    : ({} as Record<string, unknown>);

  if (!response.ok) {
    const err = new Error(
      typeof data.error === 'string'
        ? data.error
        : `Request failed (${response.status})`,
    ) as ApiError;
    err.status = response.status;
    err.data = data;
    throw err;
  }

  return data as T;
}

export async function apiDownload(path: string, fallbackName: string): Promise<void> {
  const response = await fetch(path, {
    method: 'GET',
    credentials: 'include',
    headers: buildHeaders(undefined, false),
  });
  if (!response.ok) {
    throw new Error('Failed to download file.');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
