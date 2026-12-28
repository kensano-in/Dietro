import { z } from "zod";

type ProviderName = "gemini" | "nvidia" | "groq" | "openrouter";
type Mode = "text" | "image" | "label_ocr" | "audio";
interface ApiRequest { method?: string; body?: unknown; headers: Record<string, string | string[] | undefined>; }
interface ApiResponse { status(code: number): ApiResponse; setHeader(name: string, value: string): void; json(value: unknown): void; end(): void; }
const itemSchema = z.object({ name: z.string().trim().min(1).max(120), quantity: z.number().positive().max(1000), unit: z.string().trim().min(1).max(32), gramsEstimate: z.number().nonnegative().max(100000), calories: z.number().nonnegative().max(100000), proteinG: z.number().nonnegative().max(10000), carbsG: z.number().nonnegative().max(10000), fatG: z.number().nonnegative().max(10000), fiberG: z.number().nonnegative().max(10000), confidence: z.enum(["high", "medium", "estimated"]) }).strict();
const resultSchema = z.object({ items: z.array(itemSchema).max(30), notes: z.string().max(1000).optional() }).strict();
const requestSchema = z.object({ mode: z.enum(["text", "image", "label_ocr", "audio"]), input: z.string().min(1).max(7000000), mealType: z.string().trim().min(1).max(32), provider: z.enum(["gemini", "nvidia", "groq", "openrouter"]).default("gemini"), model: z.string().trim().min(1).max(140).optional() }).strict();
const PROVIDERS: Record<ProviderName, { url: string; textModel: string; visionModel: string }> = {
  gemini: { url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions", textModel: "gemini-2.5-flash", visionModel: "gemini-2.5-flash" },
  nvidia: { url: "https://integrate.api.nvidia.com/v1/chat/completions", textModel: "nvidia/nemotron-3.5-bolt-e4b", visionModel: "nvidia/nemotron-3.5-super-vl-120b-a12b" },
  groq: { url: "https://api.groq.com/openai/v1/chat/completions", textModel: "llama-3.3-70b-versatile", visionModel: "meta-llama/llama-4-scout-17b-16e-instruct" },
  openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", textModel: "meta-llama/llama-3.3-70b-instruct:free", visionModel: "google/gemma-3-12b-it:free" },
};
const PROVIDER_ORDER: ProviderName[] = ["gemini", "nvidia", "groq", "openrouter"];
const requestWindows = new Map<string, { startedAt: number; count: number }>();
function getEnvKeys(provider: ProviderName): string[] {
  const prefix = provider.toUpperCase();
  const values = [process.env[prefix + "_API_KEYS"], process.env[prefix + "_API_KEY"], process.env[prefix + "_API_KEY_2"], process.env[prefix + "_API_KEY_3"], process.env["AI_" + prefix + "_API_KEY"]];
  return [...new Set(values.flatMap((value) => (value || "").split(",").map((key) => key.trim())).filter(Boolean))];
}
function contentFromResponse(data: unknown): string {
  if (!data || typeof data !== "object") throw new Error("Invalid provider response.");
  const choices = (data as { choices?: Array<{ message?: { content?: unknown } }> }).choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) return content.map((part) => part && typeof part === "object" && "text" in part ? String(part.text) : "").join("");
  throw new Error("Provider returned no message content.");
}
function extractJson(text: string): unknown {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("AI response did not contain JSON.");
  return JSON.parse(cleaned.slice(start, end + 1)) as unknown;
}
function buildPrompt(mode: Mode, mealType: string): string {
  const task = mode === "label_ocr" ? "Read the nutrition label. Extract foods and stated values using the serving size shown. Do not invent unavailable label values; mark inferred values estimated." : mode === "image" ? "Identify each visible food and estimate the edible portion actually shown. Separate distinct foods and avoid counting plate, packaging, garnish, or utensils." : "Parse the meal description into separate food items. Resolve quantities and household portions carefully.";
  return ["You are a careful nutrition data extractor for an Indian and global food diary.", task, "Meal type: " + mealType + ".", "Return ONLY valid JSON: { items: [{ name, quantity, unit, gramsEstimate, calories, proteinG, carbsG, fatG, fiberG, confidence }], notes? }.", "Use numeric values. confidence must be high, medium, or estimated. Mark uncertain portions estimated.", "Understand Indian household portions such as katori, roti, chapati, paratha, idli, dosa, bowl, plate, glass, scoop, piece and g. Also handle global cups, slices, tbsp, tsp and servings.", "Estimate cooked edible weights unless raw is explicit. Account for oil, ghee, sauces and fillings when visible or stated. Do not assume every roti or bowl is identical.", "Keep macros internally consistent with calories. If recipe or size is uncertain, use a reasonable estimate and note uncertainty briefly.", "Never output markdown, prose outside JSON or extra properties. If nothing is identifiable, return {\"items\":[],\"notes\":\"No food could be identified reliably.\"}."].join(" ");
}
function toDataUrl(input: string): string { return input.startsWith("data:image/") ? input : "data:image/webp;base64," + input; }
async function callChat(provider: ProviderName, key: string, model: string, mode: Mode, input: string, mealType: string): Promise<string> {
  const config = PROVIDERS[provider];
  const userContent = mode === "image" || mode === "label_ocr" ? [{ type: "text", text: buildPrompt(mode, mealType) }, { type: "image_url", image_url: { url: toDataUrl(input) } }] : [{ type: "text", text: buildPrompt(mode, mealType) + "\nMeal description: " + input }];
  const response = await fetch(config.url, { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", ...(provider === "openrouter" ? { "HTTP-Referer": process.env.APP_ORIGIN || "https://dietro.app", "X-Title": "Dietro Nutrition Tracker" } : {}) }, body: JSON.stringify({ model, temperature: 0.1, max_tokens: 1800, stream: false, messages: [{ role: "system", content: "Return strictly schema-conforming JSON only." }, { role: "user", content: userContent }], response_format: provider === "nvidia" ? undefined : { type: "json_object" } }), signal: AbortSignal.timeout(25000) });
  if (!response.ok) { const errorText = await response.text(); throw new Error("Provider request failed (" + response.status + "): " + errorText.slice(0, 180)); }
  return contentFromResponse(await response.json() as unknown);
}
async function transcribeGroq(key: string, input: string): Promise<string> {
  const binary = Buffer.from(input.replace(/^data:audio\/[^;]+;base64,/, ""), "base64");
  const form = new FormData();
  form.append("file", new Blob([binary as unknown as BlobPart], { type: "audio/webm" }), "meal-note.webm");
  form.append("model", "whisper-large-v3");
  form.append("response_format", "json");
  const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + key }, body: form, signal: AbortSignal.timeout(25000) });
  if (!response.ok) throw new Error("Groq transcription failed (" + response.status + ").");
  const result = await response.json() as { text?: string };
  if (!result.text) throw new Error("No speech was detected.");
  return result.text;
}
function getHeader(req: ApiRequest, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()] ?? req.headers[name];
  return Array.isArray(value) ? value[0] : value;
}
function allowRequest(req: ApiRequest): boolean {
  const address = getHeader(req, "x-forwarded-for")?.split(",")[0]?.trim() || getHeader(req, "x-real-ip") || "unknown";
  const now = Date.now();
  const current = requestWindows.get(address);
  if (!current || now - current.startedAt >= 60000) { requestWindows.set(address, { startedAt: now, count: 1 }); return true; }
  if (current.count >= 20) return false;
  current.count += 1;
  return true;
}
function allowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true;
  const allowed = (process.env.APP_ALLOWED_ORIGINS || "").split(",").map((item) => item.trim()).filter(Boolean);
  const deployed = process.env.VERCEL_URL ? "https://" + process.env.VERCEL_URL : "";
  return allowed.includes(origin) || origin === deployed || /^https?:\/\/localhost(:\d+)?$/.test(origin);
}
export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader("Vary", "Origin");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const origin = getHeader(req, "origin");
  if (!allowedOrigin(origin)) { res.status(403).json({ error: "Origin not allowed." }); return; }
  if (origin) { res.setHeader("Access-Control-Allow-Origin", origin); res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-User-AI-Key"); res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS"); }
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "POST") { res.status(405).json({ error: "Method not allowed." }); return; }
  if (!allowRequest(req)) { res.status(429).json({ error: "Too many requests. Try again in a minute." }); return; }
  try {
    const rawBody = JSON.stringify(req.body ?? {}) || "";
    if (rawBody.length > 7500000) { res.status(413).json({ error: "Request is too large. Use a smaller image." }); return; }
    const parsed = requestSchema.safeParse(req.body);
    if (!parsed.success) { res.status(400).json({ error: "Invalid request payload." }); return; }
    const request = parsed.data;
    const byok = getHeader(req, "x-user-ai-key")?.trim();
    const selected = request.provider;
    const ordered = [selected, ...PROVIDER_ORDER.filter((provider) => provider !== selected)];
    const failures: string[] = [];
    for (const provider of ordered) {
      if (request.mode === "audio" && provider !== "groq") continue;
      const keys = [...(provider === selected && byok ? [byok] : []), ...getEnvKeys(provider)];
      if (!keys.length) continue;
      const vision = request.mode === "image" || request.mode === "label_ocr";
      const model = provider === selected && request.model ? request.model : vision ? PROVIDERS[provider].visionModel : PROVIDERS[provider].textModel;
      if (provider === "openrouter" && !model.endsWith(":free")) { failures.push("OpenRouter accepts only :free models."); continue; }
      for (const key of keys) {
        try {
          let input = request.input;
          let mode = request.mode;
          if (mode === "audio") { input = await transcribeGroq(key, input); mode = "text"; }
          const parsedContent = resultSchema.parse(extractJson(await callChat(provider, key, model, mode, input, request.mealType)));
          res.status(200).json(parsedContent);
          return;
        } catch (error) { failures.push(provider + ": " + (error instanceof Error ? error.message : "request failed")); }
      }
    }
    res.status(502).json({ error: "No configured AI provider could complete this request.", details: failures.slice(-4) });
  } catch {
    res.status(500).json({ error: "The AI request could not be processed." });
  }
}
