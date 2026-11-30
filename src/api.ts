import type { OfflineQueuedOrder } from './types';

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (inMemoryToken) {
    headers['Authorization'] = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(path, { ...options, headers });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { error: text || 'Unexpected server response' };
  }

  if (!res.ok) {
    throw new ApiError(
      String(parsed.error || `Request failed (${res.status})`),
      res.status,
      parsed
    );
  }
  return parsed as T;
}

const OFFLINE_QUEUE_KEY = 'kaveri_offline_orders_v1';

export function getOfflineOrderQueue(username: string): OfflineQueuedOrder[] {
  try {
    const raw = localStorage.getItem(`${OFFLINE_QUEUE_KEY}_${username}`);
    return raw ? (JSON.parse(raw) as OfflineQueuedOrder[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineOrderQueue(username: string, queue: OfflineQueuedOrder[]): void {
  localStorage.setItem(`${OFFLINE_QUEUE_KEY}_${username}`, JSON.stringify(queue));
}
