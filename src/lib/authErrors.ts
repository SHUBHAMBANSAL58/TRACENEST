import firebaseConfig from '../../firebase-applet-config.json';

export interface ParsedJsonResult<T = Record<string, any>> {
  data: T | null;
  rawText: string;
}

export async function parseJsonResponse<T = Record<string, any>>(
  res: Response,
): Promise<ParsedJsonResult<T>> {
  const rawText = await res.text();
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { data: null, rawText };
  }
  const contentType = res.headers.get('content-type')?.toLowerCase() || '';
  const looksLikeJson =
    contentType.includes('application/json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[');
  if (!looksLikeJson) {
    return { data: null, rawText };
  }
  try {
    return { data: JSON.parse(trimmed) as T, rawText };
  } catch {
    return { data: null, rawText };
  }
}

export function formatApiHttpError(
  status: number,
  data: { error?: string } | null,
  fallback: string,
): string {
  if (data && typeof data.error === 'string' && data.error.trim().length > 0) {
    return data.error;
  }
  if (!data && status === 404) {
    return 'API route not found (HTTP 404). Ensure the TRACENEST backend or Vercel /api serverless functions are deployed.';
  }
  if (!data && status >= 500) {
    return `Backend service unavailable (HTTP ${status}). Please try again shortly.`;
  }
  return fallback;
}

function extractFirebaseErrorCode(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    const code = (err as { code?: unknown }).code;
    if (typeof code === 'string' && code.length > 0) {
      return code;
    }
  }
  if (err instanceof Error) {
    const match = err.message.match(/\((auth\/[a-z0-9-]+)\)/i);
    if (match?.[1]) {
      return match[1].toLowerCase();
    }
  }
  return '';
}

export function formatFirebaseAuthError(
  err: unknown,
  context?: { hostname?: string; projectId?: string },
): string {
  const code = extractFirebaseErrorCode(err);
  const hostname =
    context?.hostname ||
    (typeof window !== 'undefined' && window.location?.hostname
      ? window.location.hostname
      : 'this domain');
  const projectId = context?.projectId || firebaseConfig.projectId;

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Google Sign-In is not enabled for "${hostname}" yet. Add "${hostname}" under Firebase Console → Authentication → Settings → Authorized domains (project: ${projectId}), or sign in with Email / Preview Demo Workspace below.`;
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google Sign-In popup. Allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google Sign-In was closed before completion. Please try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting to Google Sign-In. Check your connection and try again.';
    case 'auth/operation-not-allowed':
      return `Google Sign-In is disabled in Firebase Authentication for project ${projectId}.`;
    default:
      return err instanceof Error ? err.message : 'Google Sign-In failed or was cancelled.';
  }
}
