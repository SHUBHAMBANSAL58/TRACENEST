import type { IncomingMessage, Server as HttpServer } from 'http';
import { Modality, type LiveServerMessage } from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import type { UserRole } from '../types/tracenest';
import { parseActorFromToken, readCookieValue, SESSION_COOKIE_NAME } from './auth';
import { formatGeminiError, getV1BetaAi } from './geminiFeatures';

type LiveMode = 'voice' | 'translate' | 'transcribe';

const ALLOWED_LIVE_MODES = new Set<LiveMode>(['voice', 'translate', 'transcribe']);

const SAFE_HOST_HEADER_RE = /^[a-zA-Z0-9.-]+(:\d{1,5})?$/;

function buildAllowedWsOrigins(req: IncomingMessage): Set<string> {
  const allowed = new Set<string>(['http://localhost:3000', 'http://127.0.0.1:3000']);
  let configuredHost = '';
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    try {
      const appUrl = new URL(process.env.APP_URL);
      allowed.add(appUrl.origin);
      configuredHost = appUrl.host.toLowerCase();
    } catch {
      // ignore invalid APP_URL
    }
  }
  const rawHost = typeof req.headers.host === 'string' ? req.headers.host.trim() : '';
  if (rawHost && SAFE_HOST_HEADER_RE.test(rawHost)) {
    const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    allowed.add(`${proto}://${rawHost}`);
    if (proto === 'http') {
      allowed.add(`https://${rawHost}`);
    }
  }
  const forwardedHost = typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0].trim()
    : '';
  if (
    forwardedHost &&
    SAFE_HOST_HEADER_RE.test(forwardedHost) &&
    (!configuredHost || forwardedHost.toLowerCase() === configuredHost)
  ) {
    const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    allowed.add(`${proto}://${forwardedHost}`);
  }
  return allowed;
}

function extractUpgradeToken(req: IncomingMessage): string {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  const cookieToken = readCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
  if (cookieToken) {
    return cookieToken;
  }
  const urlObj = new URL(req.url || '/ws/live', 'http://localhost');
  return (urlObj.searchParams.get('token') || '').trim();
}

export function attachLiveWebSocketServer(
  httpServer: HttpServer,
  lookupRoleByUid: (uid: string) => UserRole | undefined = () => undefined,
) {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 2 * 1024 * 1024,
  });

  httpServer.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url || '';
    if (!reqUrl.startsWith('/ws/live')) {
      return;
    }

    const origin = request.headers.origin;
    if (origin && !buildAllowedWsOrigins(request).has(origin)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    let socketFailed = false;
    const onEarlyError = () => {
      socketFailed = true;
    };
    socket.on('error', onEarlyError);

    void (async () => {
      try {
        const token = extractUpgradeToken(request);
        const actor = await parseActorFromToken(token, lookupRoleByUid);
        if (socketFailed || socket.destroyed) {
          return;
        }
        if (!actor) {
          socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
          socket.destroy();
          return;
        }
        socket.removeListener('error', onEarlyError);
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } catch {
        if (!socket.destroyed) {
          socket.write('HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\n');
          socket.destroy();
        }
      }
    })();
  });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    let session: any = null;
    try {
      const urlObj = new URL(req.url || '/ws/live', 'http://localhost');
      const rawMode = urlObj.searchParams.get('mode') || 'voice';
      const modeParam: LiveMode = ALLOWED_LIVE_MODES.has(rawMode as LiveMode)
        ? (rawMode as LiveMode)
        : 'voice';
      const rawVoice = urlObj.searchParams.get('voice') || 'Zephyr';
      const voiceName = /^[A-Za-z0-9_-]{1,40}$/.test(rawVoice) ? rawVoice : 'Zephyr';
      const rawLang = urlObj.searchParams.get('targetLang') || 'es';
      const targetLanguageCode = /^[a-zA-Z-]{2,12}$/.test(rawLang) ? rawLang : 'es';

      const liveAi = getV1BetaAi();

      const sendJson = (payload: Record<string, unknown>) => {
        if (clientWs.readyState === clientWs.OPEN) {
          clientWs.send(JSON.stringify(payload));
        }
      };

      if (modeParam === 'translate') {
        session = await liveAi.live.connect({
          model: 'gemini-4-live-translate',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            translationConfig: {
              targetLanguageCode,
              echoTargetLanguage: false,
            },
            ...(voiceName && voiceName !== 'mirror'
              ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } }
              : {}),
          } as any,
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendJson({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                sendJson({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson({ audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                sendJson({ interrupted: true });
              }
            },
            onerror: (err: unknown) => {
              sendJson({ error: err instanceof Error ? err.message : 'Live translation socket error.' });
            },
            onclose: () => {
              sendJson({ closed: true });
            },
          },
        });
      } else if (modeParam === 'transcribe') {
        session = await liveAi.live.connect({
          model: 'gemini-3.5-transcribe-live',
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: [],
            },
          } as any,
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent as any;
              if (content?.interimInputTranscription?.text) {
                sendJson({ interimTranscript: content.interimInputTranscription.text });
              }
              if (content?.inputTranscription?.text) {
                sendJson({ transcript: content.inputTranscription.text });
              }
            },
            onerror: (err: unknown) => {
              sendJson({ error: err instanceof Error ? err.message : 'Live transcription socket error.' });
            },
            onclose: () => {
              sendJson({ closed: true });
            },
          },
        });
      } else {
        session = await liveAi.live.connect({
          model: 'gemini-4-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName } },
            },
            systemInstruction:
              'You are TRACENEST Command Voice Intelligence. Give crisp, factual, concise voice answers on product safety, supply chain, and compliance.',
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.inputTranscription?.text) {
                sendJson({ inputTranscript: content.inputTranscription.text });
              }
              if (content?.outputTranscription?.text) {
                sendJson({ outputTranscript: content.outputTranscription.text });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson({ audio: part.inlineData.data });
                }
              }
              if (content?.interrupted) {
                sendJson({ interrupted: true });
              }
            },
            onerror: (err: unknown) => {
              sendJson({ error: err instanceof Error ? err.message : 'Live voice socket error.' });
            },
            onclose: () => {
              sendJson({ closed: true });
            },
          },
        });
      }

      sendJson({ ready: true, mode: modeParam });

      clientWs.on('message', (raw) => {
        if (!session) return;
        try {
          const msg = JSON.parse(raw.toString()) as { audio?: string; text?: string };
          if (typeof msg.audio === 'string' && msg.audio.length > 0 && msg.audio.length <= 512_000) {
            session.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
            });
          } else if (typeof msg.text === 'string' && msg.text.trim().length > 0 && msg.text.length <= 2000 && modeParam === 'voice') {
            session.sendRealtimeInput({ text: msg.text });
          }
        } catch {
          // ignore malformed audio frames
        }
      });

      clientWs.on('close', () => {
        try {
          session?.close?.();
        } catch {
          // ignore cleanup error
        }
      });
    } catch (err) {
      const formatted = formatGeminiError(err);
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify({ error: formatted.message }));
        clientWs.close();
      }
      try {
        session?.close?.();
      } catch {
        // ignore
      }
    }
  });
}
