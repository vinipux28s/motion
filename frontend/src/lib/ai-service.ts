/**
 * AI Service — Groq-powered text transformations
 *
 * Uses the Groq REST API (compatible with OpenAI Chat Completions format)
 * to perform writing-assistant actions on selected editor text.
 */

const GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_MODEL = "llama-3.3-70b-versatile";

/**
 * Resolve the API key from, in priority order:
 * 1. VITE_GROQ_API_KEY env var (build-time via Vite / .env file)
 * 2. User-specified key from the AI store (localStorage)
 */
export function getEffectiveApiKey(storeKey: string): string {
  return (
    (import.meta as any).env?.VITE_GROQ_API_KEY ||
    storeKey
  );
}

/** Returns true when the key comes from an environment variable */
export function isApiKeyFromEnv(): boolean {
  return !!(import.meta as any).env?.VITE_GROQ_API_KEY;
}

export type AiAction =
  | "improve"
  | "proofread"
  | "explain"
  | "summarize"
  | "reformat"
  | "shorter"
  | "longer"
  | "translate";

export interface AiRequest {
  action: AiAction;
  text: string;
  /** Required for translate action */
  language?: string;
}

export interface AiResult {
  ok: true;
  text: string;
}

export interface AiError {
  ok: false;
  error: string;
}

const SYSTEM_PROMPT = `You are a writing assistant embedded in a note-taking app called Motion. 
You receive the user's selected text and an action to perform. 
Return ONLY the transformed text — no explanations, no markdown fences, no preamble.
Preserve the original formatting (line breaks, lists, etc.) unless the action specifically requires changing it.`;

function buildUserPrompt(req: AiRequest): string {
  switch (req.action) {
    case "improve":
      return `Improve the writing quality, clarity, and flow of this text while keeping the same meaning and tone:\n\n${req.text}`;
    case "proofread":
      return `Fix all grammar, spelling, and punctuation errors in this text. Keep the original meaning and style:\n\n${req.text}`;
    case "explain":
      return `Explain the following text in simple terms. Use clear, concise language:\n\n${req.text}`;
    case "summarize":
      return `Summarize this text in a concise paragraph:\n\n${req.text}`;
    case "reformat":
      return `Reformat this text to be better structured (use bullet points, headings, or numbered lists where appropriate):\n\n${req.text}`;
    case "shorter":
      return `Make this text significantly shorter while keeping the key points:\n\n${req.text}`;
    case "longer":
      return `Expand this text with more detail, examples, and explanation while maintaining the same tone:\n\n${req.text}`;
    case "translate":
      return `Translate this text to ${req.language || "English"}. Return only the translation:\n\n${req.text}`;
  }
}

export async function callGroq(
  apiKey: string,
  req: AiRequest,
  model: string = DEFAULT_MODEL,
): Promise<AiResult | AiError> {
  if (!apiKey) {
    return { ok: false, error: "No API key configured. Add your Groq API key in Settings → General." };
  }

  if (!req.text.trim()) {
    return { ok: false, error: "No text selected." };
  }

  try {
    const response = await fetch(GROQ_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: buildUserPrompt(req) },
        ],
        temperature: 0.4,
        max_tokens: 4096,
      }),
    });

    if (!response.ok) {
      const body = await response.text();
      if (response.status === 401) {
        return { ok: false, error: "Invalid Groq API key. Check Settings → General." };
      }
      if (response.status === 429) {
        return { ok: false, error: "Rate limited by Groq. Try again in a moment." };
      }
      return { ok: false, error: `Groq API error (${response.status}): ${body.slice(0, 200)}` };
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim();

    if (!content) {
      return { ok: false, error: "No response from AI model." };
    }

    return { ok: true, text: content };
  } catch (err) {
    return { ok: false, error: `Network error: ${err instanceof Error ? err.message : "unknown"}` };
  }
}

/** Available Groq models */
export const GROQ_MODELS = [
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (recommended)" },
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B (fast)" },
  { id: "gemma2-9b-it", label: "Gemma 2 9B" },
  { id: "mixtral-8x7b-32768", label: "Mixtral 8x7B" },
] as const;

/** Common languages for the translate action */
export const TRANSLATE_LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Portuguese",
  "Italian",
  "Dutch",
  "Russian",
  "Chinese",
  "Japanese",
  "Korean",
  "Arabic",
  "Hindi",
] as const;
