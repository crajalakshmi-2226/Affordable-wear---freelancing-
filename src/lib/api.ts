export function sanitizeApiBaseUrl(raw?: string): string {
  const configured = typeof raw === 'string' ? raw.trim() : '';
  if (!configured) return '';
  if (!/^https?:\/\//i.test(configured)) {
    return '';
  }
  try {
    const parsed = new URL(configured);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return '';
    }
    if (parsed.username || parsed.password) {
      return '';
    }
    const normalizedPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${normalizedPath === '/' ? '' : normalizedPath}`;
  } catch {
    return '';
  }
}

export function resolveApiBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL
      : '';

  return sanitizeApiBaseUrl(configured);
}

export function apiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = resolveApiBaseUrl();
  return base ? `${base}${normalizedPath}` : normalizedPath;
}

export function mediaUrl(path: string): string {
  if (!path) return path;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  if (path.startsWith('/uploads/')) {
    return apiUrl(path);
  }
  return path;
}

export function describeBackendUnreachable(scope: string): string {
  const host =
    typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  const configured = resolveApiBaseUrl();
  if (configured) {
    return `${scope} backend API (${configured}) is unreachable from "${host}". Check that the backend server is running and CORS allows this domain.`;
  }
  return `${scope} backend API is unreachable on "${host}". Set VITE_API_BASE_URL to your deployed Express backend URL or open the hosted App URL with backend access.`;
}
