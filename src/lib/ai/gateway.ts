import "server-only";

// No arbitrary client-provided model, key or baseURL. Use synthetic facts only.
export type Provider = "openrouter" | "groq" | "nvidia" | "gemini" | "ollama";
type Config = { provider: Provider; url: string; model: string; key?: string };
export type ChatResult = { text: string; provider: Provider; model: string };
export type ImageInput = { mimeType: "image/jpeg" | "image/png" | "image/webp"; base64: string };

const valid = new Set<string>(["openrouter", "groq", "nvidia", "gemini", "ollama"]);

const DEFAULT_TIMEOUT_MS = 10_000;
const MAX_OUTPUT_TOKENS = 800;

export function config(
  name: string,
  env: Record<string, string | undefined> = process.env,
): Config | undefined {
  if (!valid.has(name)) return undefined;
  const p = name as Provider;
  const configs: Record<Provider, Omit<Config, "provider">> = {
    openrouter: {
      url: "https://openrouter.ai/api/v1/chat/completions",
      model: env.OPENROUTER_MODEL || "openrouter/free",
      key: env.OPENROUTER_API_KEY,
    },
    groq: {
      url: "https://api.groq.com/openai/v1/chat/completions",
      model: env.GROQ_MODEL || "",
      key: env.GROQ_API_KEY,
    },
    nvidia: {
      url: "https://integrate.api.nvidia.com/v1/chat/completions",
      model: env.NVIDIA_MODEL || "",
      key: env.NVIDIA_API_KEY,
    },
    gemini: {
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      model: env.GEMINI_MODEL || "",
      key: env.GEMINI_API_KEY,
    },
    ollama: {
      url: "http://127.0.0.1:11434/v1/chat/completions",
      model: env.OLLAMA_MODEL || "",
    },
  };
  const c = configs[p];
  if (!c.model || (!c.key && p !== "ollama")) return undefined;
  // For local Ollama use only a downloaded local model, not a cloud-tagged model.
  if (p === "ollama" && /cloud/i.test(c.model)) return undefined;
  return { provider: p, ...c };
}

export class ProviderError extends Error {
  retryable: boolean;
  constructor(message: string, retryable = false) {
    super(message);
    this.retryable = retryable;
  }
}

type ProviderPayload = {
  model?: unknown;
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
};

async function call(
  c: Config,
  system: string,
  data: string,
  fetcher: typeof fetch = fetch,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  image?: ImageInput,
): Promise<ChatResult> {
  let response: Response;
  try {
    response = await fetcher(c.url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "Content-Type": "application/json",
        ...(c.key ? { Authorization: `Bearer ${c.key}` } : {}),
      },
      body: JSON.stringify({
        model: c.model,
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content: image
              ? [
                  { type: "text", text: data },
                  {
                    type: "image_url",
                    image_url: { url: `data:${image.mimeType};base64,${image.base64}` },
                  },
                ]
              : data,
          },
        ],
        max_tokens: MAX_OUTPUT_TOKENS,
        stream: false,
      }),
    });
  } catch {
    throw new ProviderError("Provider unavailable", true);
  }
  // 429/402/401 never retries to circumvent quota or billing.
  if (!response.ok) {
    throw new ProviderError(`Provider request failed: ${response.status}`, response.status >= 500);
  }
  let payload: ProviderPayload;
  try {
    payload = (await response.json()) as ProviderPayload;
  } catch {
    throw new ProviderError("Invalid provider response");
  }
  const text = payload?.choices?.[0]?.message?.content;
  if (typeof text !== "string" || !text.trim() || text.length > 10000) {
    throw new ProviderError("No usable output");
  }
  return {
    text,
    provider: c.provider,
    model: typeof payload.model === "string" ? payload.model : c.model,
  };
}

async function completeRequest(
  system: string,
  data: string,
  image: ImageInput | undefined,
  env: Record<string, string | undefined> = process.env,
  fetcher: typeof fetch = fetch,
): Promise<ChatResult> {
  if (
    env.AI_AGENTS_ENABLED !== "true" ||
    data.length > 12000 ||
    (image !== undefined && image.base64.length > 4_000_000)
  ) {
    throw new ProviderError("AI unavailable");
  }
  const first = config(env.AI_PROVIDER || "openrouter", env);
  if (!first) throw new ProviderError("Provider not configured");
  const timeoutMs = DEFAULT_TIMEOUT_MS;
  try {
    return await call(first, system, data, fetcher, timeoutMs, image);
  } catch (error) {
    const backup = config(env.AI_FALLBACK_PROVIDER || "", env);
    // An HTTP 200 with an unusable payload is a transient routing artifact of
    // the free router, not a quota or auth problem, so it is safe to retry.
    const unusableOutput =
      error instanceof ProviderError &&
      (error.message === "No usable output" || error.message === "Invalid provider response");
    if (!(error instanceof ProviderError) || (!error.retryable && !unusableOutput)) {
      throw error;
    }
    if (backup && backup.provider !== first.provider) {
      return call(backup, system, data, fetcher, timeoutMs, image);
    }
    // Free routers can time out or route to a truncated model once; retry the
    // same provider a single time instead of giving up on the first failure.
    return call(first, system, data, fetcher, timeoutMs, image);
  }
}

export async function complete(
  system: string,
  data: string,
  env: Record<string, string | undefined> = process.env,
  fetcher: typeof fetch = fetch,
): Promise<ChatResult> {
  return completeRequest(system, data, undefined, env, fetcher);
}

export async function completeWithImage(
  system: string,
  data: string,
  image: ImageInput,
  env: Record<string, string | undefined> = process.env,
  fetcher: typeof fetch = fetch,
): Promise<ChatResult> {
  return completeRequest(system, data, image, env, fetcher);
}
