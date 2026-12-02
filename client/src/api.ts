export type Link = {
  code: string;
  url: string;
  shortUrl: string;
  createdAt: string;
  clicks: number;
};

export type LinkDetail = Link & {
  stats: {
    total: number;
    daily: { day: string; clicks: number }[];
    referrers: { referrer: string; clicks: number }[];
    browsers: { browser: string; clicks: number }[];
  };
};

export class ApiError extends Error {
  details: { field: string; message: string }[];
  constructor(message: string, details: { field: string; message: string }[] = []) {
    super(message);
    this.details = details;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? `HTTP ${res.status}`, data.details);
  return data as T;
}

export const api = {
  listLinks: () => request<Link[]>('/api/links'),
  getLink: (code: string) => request<LinkDetail>(`/api/links/${code}`),
  createLink: (input: { url: string; alias?: string }) =>
    request<Link>('/api/links', { method: 'POST', body: JSON.stringify(input) }),
  deleteLink: (code: string) => request<void>(`/api/links/${code}`, { method: 'DELETE' }),
};
