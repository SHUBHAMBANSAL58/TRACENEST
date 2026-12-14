import firebaseConfig from '../../firebase-applet-config.json';

export const GOOGLE_CHAT_PROJECT_ID = firebaseConfig.projectId || 'molten-gradient-rbvhw';
export const GOOGLE_CHAT_CONSOLE_CONFIG_URL = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${encodeURIComponent(
  GOOGLE_CHAT_PROJECT_ID,
)}`;

const CHAT_API_BASE = 'https://chat.googleapis.com/v1';

export interface GoogleChatSpace {
  name: string;
  displayName?: string;
  spaceType?: string;
  type?: string;
  threaded?: boolean;
  spaceThreadingState?: string;
  externalUserAllowed?: boolean;
}

export interface GoogleChatMessage {
  name: string;
  sender?: {
    name?: string;
    displayName?: string;
    type?: string;
  };
  createTime?: string;
  text?: string;
  formattedText?: string;
  thread?: {
    name?: string;
  };
}

export interface GoogleChatErrorInfo {
  code:
    | 'CHAT_APP_NOT_CONFIGURED'
    | 'UNAUTHORIZED'
    | 'FORBIDDEN'
    | 'BAD_REQUEST'
    | 'API_ERROR';
  status: number;
  title: string;
  message: string;
  consoleUrl?: string;
  requiresReauth: boolean;
}

export class GoogleChatApiError extends Error {
  info: GoogleChatErrorInfo;
  constructor(info: GoogleChatErrorInfo) {
    super(info.message);
    this.name = 'GoogleChatApiError';
    this.info = info;
  }
}

export function parseGoogleChatApiError(status: number, bodyText: string): GoogleChatErrorInfo {
  let rawMessage = bodyText.trim();
  try {
    const parsed = JSON.parse(bodyText);
    if (parsed?.error?.message) {
      rawMessage = String(parsed.error.message);
    }
  } catch {
    // Keep plain text body
  }

  const lower = rawMessage.toLowerCase();

  if (
    status === 404 ||
    lower.includes('google chat app not found') ||
    lower.includes('configure the app in the google cloud console')
  ) {
    return {
      code: 'CHAT_APP_NOT_CONFIGURED',
      status: status || 404,
      title: 'Google Chat app configuration required in Cloud Console',
      message:
        rawMessage ||
        'Google Chat app not found. To create a Chat app, you must turn on the Chat API and configure the app in the Google Cloud console.',
      consoleUrl: GOOGLE_CHAT_CONSOLE_CONFIG_URL,
      requiresReauth: false,
    };
  }

  if (status === 401) {
    return {
      code: 'UNAUTHORIZED',
      status: 401,
      title: 'Google Workspace OAuth session expired',
      message:
        'Your in-memory Google Chat access token expired or was revoked. Use Sign in with Google below to re-authorize.',
      requiresReauth: true,
    };
  }

  if (status === 403) {
    return {
      code: 'FORBIDDEN',
      status: 403,
      title: 'Workspace account or permission error',
      message: `${
        rawMessage || 'Access denied by Google Chat API.'
      } Note: Google Chat API requires a Business or Enterprise Google Workspace account (consumer @gmail.com accounts are not supported).`,
      consoleUrl: GOOGLE_CHAT_CONSOLE_CONFIG_URL,
      requiresReauth: false,
    };
  }

  if (status === 400) {
    return {
      code: 'BAD_REQUEST',
      status: 400,
      title: 'Invalid Google Chat request',
      message: rawMessage || 'The Google Chat API rejected the request payload.',
      requiresReauth: false,
    };
  }

  return {
    code: 'API_ERROR',
    status,
    title: 'Google Chat API request failed',
    message: rawMessage || `Google Chat API returned HTTP ${status}.`,
    requiresReauth: false,
  };
}

async function chatFetch<T>(
  accessToken: string,
  path: string,
  init: RequestInit = {},
): Promise<T> {
  if (!accessToken) {
    throw new GoogleChatApiError({
      code: 'UNAUTHORIZED',
      status: 401,
      title: 'Not connected to Google Chat',
      message: 'Sign in with Google Workspace to obtain an in-memory Chat access token first.',
      requiresReauth: true,
    });
  }

  const res = await fetch(`${CHAT_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  const text = await res.text();
  if (!res.ok) {
    throw new GoogleChatApiError(parseGoogleChatApiError(res.status, text));
  }

  return text ? (JSON.parse(text) as T) : ({} as T);
}

export async function listChatSpaces(accessToken: string): Promise<GoogleChatSpace[]> {
  const data = await chatFetch<{ spaces?: GoogleChatSpace[] }>(accessToken, '/spaces?pageSize=50');
  return data.spaces || [];
}

export async function listSpaceMessages(
  accessToken: string,
  spaceName: string,
): Promise<GoogleChatMessage[]> {
  const safeSpace = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  const data = await chatFetch<{ messages?: GoogleChatMessage[] }>(
    accessToken,
    `/${safeSpace}/messages?pageSize=25&orderBy=createTime%20desc`,
  );
  return data.messages || [];
}

export async function createChatSpace(
  accessToken: string,
  displayName: string,
  spaceType: 'SPACE' | 'GROUP_CHAT' = 'SPACE',
): Promise<GoogleChatSpace> {
  return chatFetch<GoogleChatSpace>(accessToken, '/spaces', {
    method: 'POST',
    body: JSON.stringify({
      displayName: displayName.trim(),
      spaceType,
    }),
  });
}

export async function sendChatMessage(
  accessToken: string,
  spaceName: string,
  text: string,
): Promise<GoogleChatMessage> {
  const safeSpace = spaceName.startsWith('spaces/') ? spaceName : `spaces/${spaceName}`;
  return chatFetch<GoogleChatMessage>(accessToken, `/${safeSpace}/messages`, {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export interface RecallDispatchInput {
  productName?: string;
  brand?: string;
  modelNumber?: string;
  batchNumber?: string;
  noticeCode?: string;
  noticeTitle?: string;
  severity?: string;
  issuingAuthority?: string;
  actionRequired?: string;
}

export function formatRecallDispatchMessage(input: RecallDispatchInput): string {
  const lines: string[] = ['[TRACENEST Safety & Passport Alert]'];
  if (input.noticeCode || input.noticeTitle) {
    lines.push(
      `Notice: ${[input.noticeCode, input.noticeTitle].filter(Boolean).join(' — ')}`,
    );
  }
  if (input.severity) {
    lines.push(`Severity: ${input.severity.toUpperCase()}`);
  }
  if (input.issuingAuthority) {
    lines.push(`Issuing Authority: ${input.issuingAuthority}`);
  }
  if (input.productName || input.brand || input.modelNumber) {
    lines.push(
      `Product: ${[input.brand, input.productName, input.modelNumber ? `(Model ${input.modelNumber})` : '']
        .filter(Boolean)
        .join(' ')}`,
    );
  }
  if (input.batchNumber) {
    lines.push(`Batch / Lot: ${input.batchNumber}`);
  }
  if (input.actionRequired) {
    lines.push(`Recommended Action: ${input.actionRequired}`);
  }
  lines.push('Source record tracked in TRACENEST Product Safety Ecosystem.');
  return lines.join('\n');
}
