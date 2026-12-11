import Groq from "groq-sdk";
import type { z } from "zod";

const DEFAULT_MODELS = [
  "openai/gpt-oss-120b",
  "qwen/qwen3.8-27b",
  "openai/gpt-oss-20b",
];
const MAX_VALIDATION_RETRIES = 2;
const MAX_RATE_LIMIT_RETRIES = 3;

let cachedClient: Groq | null = null;
let workingModel: string | null = null;

function getModelCandidates(): string[] {
  const envModel = process.env.GROQ_MODEL?.trim();
  if (envModel) {
    return [envModel, ...DEFAULT_MODELS.filter((m) => m !== envModel)];
  }
  if (workingModel) {
    return [workingModel, ...DEFAULT_MODELS.filter((m) => m !== workingModel)];
  }
  return DEFAULT_MODELS;
}

function isModelNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const maybe = err as { status?: number; code?: string; message?: string };
  if (maybe.status === 404) return true;
  if (maybe.code === "model_not_found") return true;
  if (typeof maybe.message === "string" && maybe.message.includes("model_not_found")) {
    return true;
  }
  return false;
}

function getGroqClient(): Groq {
  if (typeof window !== "undefined") {
    throw new Error("lib/groq.ts must only be used on the server.");
  }
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "Missing GROQ_API_KEY in environment. Add it to .env.local before running the agent."
    );
  }
  if (!cachedClient) {
    cachedClient = new Groq({ apiKey });
  }
  return cachedClient;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const maybe = err as { status?: number; code?: string; message?: string };
  if (maybe.status === 429) return true;
  if (maybe.code === "rate_limit_exceeded") return true;
  if (typeof maybe.message === "string" && maybe.message.includes("429")) return true;
  return false;
}

async function createCompletionWithBackoff(
  client: Groq,
  messages: Groq.Chat.Completions.ChatCompletionMessageParam[]
): Promise<string> {
  const candidates = getModelCandidates();
  let lastError: unknown;

  for (const model of candidates) {
    let attempt = 0;
    while (true) {
      try {
        const response = await client.chat.completions.create({
          model,
          temperature: 0.2,
          response_format: { type: "json_object" },
          messages,
        });

        const content = response.choices?.[0]?.message?.content;
        if (!content) {
          throw new Error("Groq returned an empty response.");
        }
        workingModel = model;
        return content;
      } catch (err) {
        lastError = err;
        if (isModelNotFoundError(err)) {
          break; // try next fallback model
        }
        if (isRateLimitError(err) && attempt < MAX_RATE_LIMIT_RETRIES) {
          const baseMs = 1000 * Math.pow(2, attempt);
          const jitterMs = Math.floor(Math.random() * 400);
          await sleep(baseMs + jitterMs);
          attempt++;
          continue;
        }
        throw err;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("No available Groq models succeeded.");
}

export async function callJson<T>(
  systemPrompt: string,
  userPrompt: string,
  zodSchema: z.ZodType<T>
): Promise<T> {
  const client = getGroqClient();

  const messages: Groq.Chat.Completions.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content: `${systemPrompt}\n\nYou MUST respond with valid JSON only.`,
    },
    {
      role: "user",
      content: userPrompt,
    },
  ];

  let lastError = "Unknown validation error";

  for (let attempt = 0; attempt <= MAX_VALIDATION_RETRIES; attempt++) {
    const raw = await createCompletionWithBackoff(client, messages);

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch (parseErr) {
      lastError = `Invalid JSON syntax: ${
        parseErr instanceof Error ? parseErr.message : String(parseErr)
      }`;
      messages.push({ role: "assistant", content: raw });
      messages.push({
        role: "user",
        content: `Your previous response was not valid JSON (${lastError}). Fix it and return valid JSON matching the required schema.`,
      });
      continue;
    }

    const result = zodSchema.safeParse(parsed);
    if (result.success) {
      return result.data;
    }

    lastError = result.error.issues
      .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
      .join("; ");

    messages.push({ role: "assistant", content: raw });
    messages.push({
      role: "user",
      content: `Your JSON failed schema validation with these errors:\n${lastError}\nFix all errors and return valid JSON only.`,
    });
  }

  throw new Error(
    `Groq callJson failed after ${MAX_VALIDATION_RETRIES + 1} attempts: ${lastError}`
  );
}
