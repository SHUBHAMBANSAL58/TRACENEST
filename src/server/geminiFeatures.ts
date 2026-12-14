import { GoogleGenAI, Type } from '@google/genai';
import { parseDocumentBuffer } from './docParser';
import {
  chunkDocumentText,
  formatChunksForPrompt,
  retrieveRelevantChunks,
} from '../lib/ragChunker';

function getApiKey(): string {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server. Please add it in Settings > Secrets.');
  }
  return apiKey;
}

let cachedStandardClient: GoogleGenAI | null = null;
let cachedStandardKey: string | null = null;
let cachedBetaClient: GoogleGenAI | null = null;
let cachedBetaKey: string | null = null;

export function getStandardAi(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!cachedStandardClient || cachedStandardKey !== apiKey) {
    cachedStandardKey = apiKey;
    cachedStandardClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: 60_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return cachedStandardClient;
}

export function getV1BetaAi(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!cachedBetaClient || cachedBetaKey !== apiKey) {
    cachedBetaKey = apiKey;
    cachedBetaClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 60_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return cachedBetaClient;
}

export function formatGeminiError(err: unknown): { status: number; message: string; isBillingOrQuota: boolean } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  if (lower.includes('not configured')) {
    return { status: 400, message: raw, isBillingOrQuota: false };
  }
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('billing') ||
    lower.includes('freetier = 0')
  ) {
    return {
      status: 429,
      message: `${raw} (This capability may require a paid Gemini API key in Settings > Secrets -> GEMINI_API_KEY.)`,
      isBillingOrQuota: true,
    };
  }
  if (lower.includes('403') || lower.includes('permission_denied')) {
    return {
      status: 403,
      message: `${raw} (Check Gemini API key permissions or paid tier eligibility in Settings > Secrets.)`,
      isBillingOrQuota: true,
    };
  }
  if (lower.includes('400') || lower.includes('invalid_argument')) {
    return { status: 400, message: raw, isBillingOrQuota: false };
  }
  return { status: 502, message: raw, isBillingOrQuota: false };
}

export function cosineSimilarity(vecA: number[], vecB: number[]): number {
  const len = Math.min(vecA.length, vecB.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

export interface DecisionQuestionSpec {
  id: string;
  type: 'noul' | 'choice' | 'score';
  instructions: string;
  trueDescription?: string;
  falseDescription?: string;
  choiceCriteria?: Record<string, string>;
  scoreRubric?: string[];
}

export async function runDecisionEvaluation(input: {
  textInput?: string;
  imageBase64?: string;
  imageMimeType?: string;
  questions: DecisionQuestionSpec[];
}) {
  const decisionsAi = getV1BetaAi();

  const contentBlocks: Array<
    | { type: 'text'; text: string }
    | { type: 'image'; data: string; mime_type: string; resolution: 'low' | 'medium' }
  > = [];

  if (input.textInput?.trim()) {
    contentBlocks.push({ type: 'text', text: input.textInput.trim() + '\n' });
  }
  if (input.imageBase64 && input.imageMimeType) {
    contentBlocks.push({
      type: 'image',
      data: input.imageBase64,
      mime_type: input.imageMimeType,
      resolution: 'medium',
    });
  }

  if (contentBlocks.length === 0) {
    throw new Error('Decision evaluation requires text or image input.');
  }

  const questionsMap: Record<string, any> = {};
  for (const q of input.questions) {
    const safeKey = q.id.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'question_1';
    if (q.type === 'noul') {
      questionsMap[safeKey] = {
        type: 'noul',
        instructions: q.instructions,
        ...(q.trueDescription || q.falseDescription
          ? {
              criteria: {
                true_description: q.trueDescription || 'Condition is met.',
                false_description: q.falseDescription || 'Condition is not met.',
              },
            }
          : {}),
      };
    } else if (q.type === 'choice') {
      const criteria = { ...(q.choiceCriteria || { approve: 'Approve', review: 'Escalate', other: 'Other' }) };
      if (!('other' in criteria)) {
        criteria.other = 'Anything outside listed categories.';
      }
      questionsMap[safeKey] = {
        type: 'choice',
        instructions: q.instructions,
        criteria,
      };
    } else {
      const rubric = (q.scoreRubric && q.scoreRubric.length >= 2)
        ? q.scoreRubric
        : ['Low / Nominal', 'Moderate / Monitor', 'High / Action Needed', 'Critical / Immediate'];
      questionsMap[safeKey] = {
        type: 'score',
        instructions: q.instructions,
        criteria: rubric,
      };
    }
  }

  const result = await decisionsAi.decisions.create({
    model: 'gemini-decision-1',
    input: contentBlocks as any,
    questions: questionsMap,
  });

  return {
    answers: result.answers ?? {},
    promptFeedback: (result as any).prompt_feedback ?? null,
    usage: (result as any).usage ?? null,
  };
}

export type ChatRolePreset = 'safety_analyst' | 'compliance_officer' | 'supply_chain' | 'hardware_engineer';

const CHAT_PRESET_PROMPTS: Record<ChatRolePreset, string> = {
  safety_analyst:
    'You are the TRACENEST Product Safety Analyst. Provide concise, evidence-oriented guidance on recalls, thermal hazards, batch numbers, and safety verification. Never claim unverified certifications.',
  compliance_officer:
    'You are a Global Product Compliance Officer specializing in EU GPSR, EU CRA, BIS CRS, CPSC, and Digital Product Passports. Cite specific standards or notice uncertainties honestly.',
  supply_chain:
    'You are a Supply Chain & Sourcing Strategist. Focus on BOM single-source risk, regional logistics hubs, port disruptions, and mitigation contingency routes.',
  hardware_engineer:
    'You are a Principal Hardware Systems Engineer. Provide actionable diagnostics on thermal limits, PCB subassemblies, firmware SBOM risk, and repairability.',
};

export async function runMultiTurnChat(input: {
  history: Array<{ role: 'user' | 'model'; text: string }>;
  message: string;
  model?: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite' | 'gemini-4-neon' | 'gemini-4-carbon';
  rolePreset?: ChatRolePreset;
  grounding?: 'none' | 'search' | 'maps';
  latLng?: { latitude: number; longitude: number };
}) {
  const ai = getStandardAi();
  const model = input.model || 'gemini-4-hydrogen';
  const systemInstruction = CHAT_PRESET_PROMPTS[input.rolePreset || 'safety_analyst'];

  const tools: Array<Record<string, any>> = [];
  let toolConfig: Record<string, any> | undefined;

  if (input.grounding === 'search') {
    tools.push({ googleSearch: {} });
  } else if (input.grounding === 'maps') {
    tools.push({ googleMaps: {} });
    if (input.latLng) {
      toolConfig = {
        retrievalConfig: {
          latLng: {
            latitude: input.latLng.latitude,
            longitude: input.latLng.longitude,
          },
        },
      };
    }
  }

  const chat = ai.chats.create({
    model,
    history: input.history.map((h) => ({
      role: h.role,
      parts: [{ text: h.text }],
    })),
    config: {
      systemInstruction,
      ...(tools.length > 0 ? { tools } : {}),
      ...(toolConfig ? { toolConfig } : {}),
    },
  });

  const response = await chat.sendMessage({ message: input.message });
  const rawChunks = (response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? []) as Array<{
    web?: { uri?: string; title?: string };
    maps?: {
      uri?: string;
      title?: string;
      placeAnswerSources?: { reviewSnippets?: Array<{ googleMapsUri?: string; authorAttribution?: { displayName?: string }; text?: string }> };
    };
  }>;

  const sources: Array<{ type: 'web' | 'maps'; title: string; uri: string; snippet?: string }> = [];
  for (const c of rawChunks) {
    if (c.web?.uri) {
      sources.push({
        type: 'web',
        title: c.web.title || c.web.uri,
        uri: c.web.uri,
      });
    }
    if (c.maps?.uri) {
      const reviewSnippet = c.maps.placeAnswerSources?.reviewSnippets?.[0]?.text;
      sources.push({
        type: 'maps',
        title: c.maps.title || 'Google Maps Place',
        uri: c.maps.uri,
        snippet: reviewSnippet,
      });
    }
  }

  return {
    text: response.text || '',
    modelUsed: model,
    grounding: input.grounding || 'none',
    sources,
  };
}

export async function analyzeUploadedDocument(input: {
  filename: string;
  mimeType: string;
  fileBase64: string;
  question: string;
}) {
  const ai = getStandardAi();
  const buffer = Buffer.from(input.fileBase64, 'base64');
  const lower = input.filename.toLowerCase();

  const isPdf = lower.endsWith('.pdf') || input.mimeType === 'application/pdf';
  const isImage = input.mimeType.startsWith('image/');

  if (isPdf || isImage) {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: isPdf ? 'application/pdf' : input.mimeType,
              data: input.fileBase64,
            },
          },
          {
            text: `Analyze this uploaded document (${input.filename}) thoroughly.\nOperator request: ${input.question || 'Provide a structured executive summary, key tables/clauses, risk flags, and action items.'}`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are the TRACENEST Multimodal Document Intelligence Analyst. Extract grounded findings, tables, and compliance gaps clearly in Markdown. Never invent missing figures.',
      },
    });
    return {
      filename: input.filename,
      detectedFormat: isPdf ? 'pdf' : 'image',
      sectionCount: 1,
      warnings: [] as string[],
      analysis: response.text || '',
      previewExcerpt: isPdf ? 'Native PDF analyzed directly by Gemini.' : 'Native image analyzed directly by Gemini.',
    };
  }

  const parsed = await parseDocumentBuffer({
    filename: input.filename,
    mimeType: input.mimeType,
    buffer,
  });

  const chunks = chunkDocumentText(parsed.extractedText, {
    maxChunkChars: 1800,
    overlapChars: 180,
  });
  const query =
    input.question?.trim() ||
    'Provide a structured executive summary, key metrics/tables, compliance or supply risks, and concrete next steps.';
  const retrievedChunks = retrieveRelevantChunks(chunks, query, 10);
  const groundedContext =
    retrievedChunks.length > 0
      ? formatChunksForPrompt(retrievedChunks)
      : parsed.extractedText.slice(0, 18_000);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this extracted ${parsed.format.toUpperCase()} document (${input.filename}) using the retrieved RAG chunks below (${retrievedChunks.length} of ${chunks.length} total chunks).
Operator request: ${query}

Cite specific evidence using inline [chunk-NN] tags wherever referencing facts, figures, or table rows. If something is absent from the retrieved chunks, state that explicitly rather than guessing.

<retrieved_chunks>
${groundedContext}
</retrieved_chunks>`,
    config: {
      systemInstruction:
        'You are the TRACENEST Document & Spreadsheet Analyst. Analyze the retrieved document chunks and Markdown tables faithfully, cite [chunk-NN] anchors inline, and output clear Markdown sections.',
    },
  });

  return {
    filename: input.filename,
    detectedFormat: parsed.format,
    sectionCount: parsed.sectionCount,
    warnings: parsed.warnings,
    analysis: response.text || '',
    previewExcerpt: parsed.extractedText.slice(0, 800),
    totalChunks: chunks.length,
    retrievedChunkIds: retrievedChunks.map((c) => c.id),
  };
}

export async function startDeepResearchTask(input: {
  topic: string;
  includeVisualization?: boolean;
}) {
  const ai = getStandardAi();
  const interaction = await ai.interactions.create({
    agent: 'deep-research-preview-04-2026',
    input: input.topic,
    background: true,
    agent_config: {
      type: 'deep-research',
      thinking_summaries: 'auto',
      ...(input.includeVisualization ? { visualization: 'auto' } : {}),
    } as any,
  });

  return {
    interactionId: interaction.id,
    status: interaction.status ?? 'in_progress',
  };
}

export async function pollDeepResearchTask(interactionId: string) {
  const ai = getStandardAi();
  const result = await ai.interactions.get(interactionId);

  const steps = (result.steps ?? []) as Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string; data?: string; mime_type?: string }>;
    thoughts?: Array<{ text?: string }>;
  }>;

  const thoughts: string[] = [];
  let reportMarkdown = '';
  const images: Array<{ dataUrl: string }> = [];

  for (const step of steps) {
    if (step.type === 'thought' || step.type === 'reasoning') {
      for (const c of step.content ?? []) {
        if (c.text) thoughts.push(c.text);
      }
    }
    if (step.thoughts) {
      for (const t of step.thoughts) {
        if (t.text) thoughts.push(t.text);
      }
    }
    if (step.type === 'model_output') {
      for (const c of step.content ?? []) {
        if (c.type === 'text' && c.text) {
          reportMarkdown += c.text;
        } else if (c.type === 'image' && c.data) {
          images.push({
            dataUrl: `data:${c.mime_type || 'image/png'};base64,${c.data}`,
          });
        }
      }
    }
  }

  return {
    interactionId: result.id,
    status: result.status,
    error: (result as any).error ?? null,
    thoughts,
    reportMarkdown,
    images,
    stepCount: steps.length,
  };
}

export async function runSemanticEmbeddingSearch(input: {
  queryText?: string;
  queryMediaBase64?: string;
  queryMediaMimeType?: string;
  candidates: Array<{ id: string; title: string; subtitle: string; category: string; textToEmbed: string }>;
}) {
  const ai = getStandardAi();
  const queryParts: Array<string | { inlineData: { data: string; mimeType: string } }> = [];
  if (input.queryText?.trim()) {
    queryParts.push(input.queryText.trim());
  }
  if (input.queryMediaBase64 && input.queryMediaMimeType) {
    queryParts.push({
      inlineData: {
        data: input.queryMediaBase64,
        mimeType: input.queryMediaMimeType,
      },
    });
  }
  if (queryParts.length === 0) {
    throw new Error('Provide text or media to run semantic embedding search.');
  }

  const trimmedCandidates = input.candidates.slice(0, 32);
  if (trimmedCandidates.length === 0) {
    return { matches: [] };
  }

  const [queryEmbResp, candidateEmbResp] = await Promise.all([
    ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: queryParts.length === 1 ? queryParts[0] : (queryParts as any),
    }),
    ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: trimmedCandidates.map((c) => c.textToEmbed),
    }),
  ]);

  const queryVec = queryEmbResp.embeddings?.[0]?.values ?? [];
  const candidateEmbs = candidateEmbResp.embeddings ?? [];

  const ranked = trimmedCandidates
    .map((c, idx) => {
      const vec = candidateEmbs[idx]?.values ?? [];
      const similarity = cosineSimilarity(queryVec, vec);
      return {
        id: c.id,
        title: c.title,
        subtitle: c.subtitle,
        category: c.category,
        similarityScore: Number(similarity.toFixed(4)),
      };
    })
    .sort((a, b) => b.similarityScore - a.similarityScore);

  return {
    modelUsed: 'gemini-embedding-2',
    dimensions: queryVec.length,
    matches: ranked,
  };
}

export async function generateOrEditImageAsset(input: {
  prompt: string;
  aspectRatio?: string;
  imageSize?: '1K' | '2K' | '4K';
  highQuality?: boolean;
  useSearchGrounding?: boolean;
  sourceImageBase64?: string;
  sourceImageMimeType?: string;
}) {
  const ai = getStandardAi();
  const useNano3 = Boolean(
    input.highQuality ||
      input.useSearchGrounding ||
      (input.imageSize && input.imageSize !== '1K') ||
      ['1:4', '1:8', '4:1', '8:1'].includes(input.aspectRatio || ''),
  );
  const model = useNano3 ? 'gemini-nano-banana-3' : 'gemini-3.1-flash-lite-image';

  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [];
  if (input.sourceImageBase64 && input.sourceImageMimeType) {
    parts.push({
      inlineData: {
        data: input.sourceImageBase64,
        mimeType: input.sourceImageMimeType,
      },
    });
  }
  parts.push({ text: input.prompt });

  const config: Record<string, any> = {
    imageConfig: {
      aspectRatio: input.aspectRatio || '1:1',
      ...(useNano3 && input.imageSize ? { imageSize: input.imageSize } : {}),
    },
  };

  if (useNano3 && input.useSearchGrounding) {
    config.tools = [
      {
        googleSearch: {
          searchTypes: {
            webSearch: {},
            imageSearch: {},
          },
        },
      },
    ];
  }

  const response = await ai.models.generateContent({
    model,
    contents: { parts },
    config,
  });

  const images: string[] = [];
  let textNote = '';
  for (const part of response.candidates?.[0]?.content?.parts ?? []) {
    if ((part as any).thought) continue;
    if (part.inlineData?.data) {
      const mime = part.inlineData.mimeType ?? 'image/png';
      images.push(`data:${mime};base64,${part.inlineData.data}`);
    } else if (part.text) {
      textNote += part.text;
    }
  }

  if (images.length === 0) {
    throw new Error(textNote || 'Model returned no image data.');
  }

  return {
    modelUsed: model,
    images,
    textNote,
  };
}

export async function generateLyriaMusic(input: {
  prompt: string;
  proMode?: boolean;
  referenceImageBase64?: string;
  referenceImageMimeType?: string;
}) {
  const ai = getStandardAi();
  const model = input.proMode ? 'lyria-3-pro-preview' : 'lyria-3-clip-preview';

  const contents =
    input.referenceImageBase64 && input.referenceImageMimeType
      ? {
          parts: [
            { text: input.prompt },
            {
              inlineData: {
                data: input.referenceImageBase64,
                mimeType: input.referenceImageMimeType,
              },
            },
          ],
        }
      : input.prompt;

  const responseStream = await ai.models.generateContentStream({
    model,
    contents,
  });

  const audioChunks: Buffer[] = [];
  let lyrics = '';
  let mimeType = 'audio/mpeg';

  for await (const chunk of responseStream) {
    const parts = chunk.candidates?.[0]?.content?.parts;
    if (!parts) continue;
    for (const part of parts) {
      if (part.inlineData?.data) {
        if (audioChunks.length === 0 && part.inlineData.mimeType) {
          mimeType = part.inlineData.mimeType;
        }
        audioChunks.push(Buffer.from(part.inlineData.data, 'base64'));
      }
      if (part.text) {
        lyrics += part.text;
      }
    }
  }

  if (audioChunks.length === 0) {
    throw new Error('Lyria did not return encoded audio chunks.');
  }

  const audioBase64 = Buffer.concat(audioChunks).toString('base64');
  return {
    modelUsed: model,
    audioDataUrl: `data:${mimeType};base64,${audioBase64}`,
    lyrics: lyrics.trim(),
  };
}

export async function generateOmniVideo(input: {
  prompt: string;
  aspectRatio?: '16:9' | '9:16';
  duration?: string;
  resolution?: '360p' | '720p' | '1080p' | '4k';
  sourceImageBase64?: string;
  sourceImageMimeType?: string;
  previousInteractionId?: string;
}) {
  const ai = getStandardAi();

  const payloadInput =
    input.sourceImageBase64 && input.sourceImageMimeType
      ? [
          {
            type: 'image' as const,
            mime_type: input.sourceImageMimeType,
            data: input.sourceImageBase64,
          },
          {
            type: 'text' as const,
            text: input.prompt,
          },
        ]
      : input.prompt;

  const interaction = await ai.interactions.create(
    {
      model: 'gemini-omni-1.2-flash',
      ...(input.previousInteractionId ? { previous_interaction_id: input.previousInteractionId } : {}),
      input: payloadInput as any,
      background: false,
      store: true,
      stream: false,
      response_format: {
        type: 'video',
        aspect_ratio: input.aspectRatio || '16:9',
        duration: (input.duration || '6s') as any,
        resolution: (input.resolution || '720p') as any,
      },
    } as any,
    { timeout: 300_000 },
  );

  const videoPart = (interaction as any).output_video;
  if (!videoPart?.data) {
    throw new Error('Video generation returned no output_video payload.');
  }

  const mimeType = videoPart.mime_type || 'video/mp4';
  return {
    interactionId: interaction.id,
    videoDataUrl: `data:${mimeType};base64,${videoPart.data}`,
  };
}

export async function transcribeAudioFile(input: {
  audioBase64: string;
  mimeType: string;
  prompt?: string;
}) {
  const ai = getStandardAi();
  const response = await ai.models.generateContent({
    model: 'gemini-3.5-transcribe',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: input.mimeType || 'audio/mp3',
            data: input.audioBase64,
          },
        },
        { text: input.prompt?.trim() || 'Transcribe this audio accurately with speaker breaks where clear.' },
      ],
    },
  });
  return {
    modelUsed: 'gemini-3.5-transcribe',
    transcript: response.text || '',
  };
}

export async function synthesizeSpeechAudio(input: {
  text: string;
  voiceName?: string;
  style?: string;
  flagship?: boolean;
}) {
  const ttsAi = getV1BetaAi();
  const model = input.flagship ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
  const response = await ttsAi.models.generateContent({
    model,
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: input.text,
            ...(input.style ? { speechMetadata: { style: input.style } } : {}),
          } as any,
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: input.voiceName || 'Kore' },
        },
      },
    },
  });

  const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!base64Audio) {
    throw new Error('TTS returned no audio data.');
  }
  return {
    modelUsed: model,
    audioDataUrl: `data:audio/wav;base64,${base64Audio}`,
  };
}

export async function createGenieWorldSession() {
  const serverAi = getV1BetaAi();
  const interaction = await serverAi.interactions.create({
    model: 'models/genie-4',
    api_version: 'v1beta',
  } as any);
  const tokenResp = await serverAi.interactions.authTokens.create(interaction.id, {
    api_version: 'v1beta',
  } as any);
  return {
    interactionId: interaction.id,
    authToken: (tokenResp as any).auth_token,
  };
}

export async function listPrebuiltLiveVoices() {
  const liveAi = getV1BetaAi();
  const resp = await (liveAi as any).voices.list({
    type: ['prebuilt'],
    page_size: 40,
  });
  return (resp?.voices ?? []).map((v: any) => ({
    id: v.id,
    displayName: v.display_name || v.id,
    languageCode: v.language_code || 'en-US',
    gender: v.gender || 'neutral',
  }));
}
