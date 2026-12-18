// Tide & Tackle: identify a fish from a catch photo with Claude.
//
// The Anthropic key lives in this function's secrets (ANTHROPIC_API_KEY), never
// in the app. Every call is logged in public.ai_usage with its cost, and calls
// are refused once the monthly cap or a person's daily limit (public.ai_settings)
// is reached. Only signed-in family can call it.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = "claude-opus-5-5";

// US$ per million tokens, by the model that actually answered (a declined
// request can be re-run on a fallback model).
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-opus-5-5": { input: 4, output: 20 },
  "claude-opus-5": { input: 5, output: 25 },
  "claude-opus-4-8": { input: 5, output: 25 },
};
const PRICE_UNKNOWN = { input: 5, output: 25 };

// Names used by the app's Tracker tab, so an answer lines up with it.
const TRACKED = [
  "Snapper", "King George Whiting", "Southern School Whiting", "Sand Flathead", "Rock Flathead", "Tiger Flathead",
  "Australian Salmon", "Calamari", "Gould’s Squid", "Giant Cuttlefish", "Octopus", "Gummy Shark", "School Shark",
  "Elephant Fish", "Port Jackson Shark", "Draughtboard Shark", "Eagle Ray", "Smooth Stingray", "Fiddler Ray", "Garfish",
  "Silver Trevally", "Yellowtail Kingfish", "Snook", "Barracouta", "Tailor", "Leatherjacket", "Red Mullet", "Sweep",
  "Luderick", "Zebrafish", "Wrasse", "Magpie Perch", "Trumpeter", "Mackerel", "Yellowtail Scad", "Pike (Long-finned)",
  "Gurnard", "Morwong", "Ling", "Southern Bluefin Tuna", "Mako Shark", "Black Bream", "Yellowfin Bream", "Estuary Perch",
  "Dusky Flathead", "Mulloway", "Yelloweye Mullet", "Sea Mullet", "Flounder", "Tarwhine", "Australian Bass", "Brown Trout",
  "Rainbow Trout", "Brook Trout", "Chinook Salmon", "Tiger Trout", "Atlantic Salmon", "Redfin", "Murray Cod",
  "Golden Perch", "Macquarie Perch", "Silver Perch", "River Blackfish", "Freshwater Catfish", "Short-finned Eel", "Tench",
  "Carp", "Yabby",
];

const SYSTEM = `You identify fish and other catches (squid, octopus, rays, sharks, yabbies) from anglers' photos, mostly from Victoria, Australia.

Name the species from what the photo shows. If it matches one of these names, use that exact name: ${TRACKED.join(", ")}. Otherwise give the usual Australian common name.

Be honest about uncertainty. Similar species (e.g. the flatheads, the breams, salmon vs. tailor, gummy vs. school shark) often can't be told apart from one photo; say so with a lower confidence, list the look-alikes, and say what to check (a fin, a marking, the tail). Base key_features only on what is visible in this photo. If there's no fish or other catch in the photo, set is_catch to false and leave species empty.

For advice, give one short practical sentence: what to check to confirm the ID, or how to take a clearer photo. Don't state size or bag limits; the app has a Rules tab for that.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    is_catch: { type: "boolean" },
    species: { type: "string" },
    scientific_name: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    key_features: { type: "array", items: { type: "string" } },
    alternatives: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: { species: { type: "string" }, how_to_tell: { type: "string" } },
        required: ["species", "how_to_tell"],
      },
    },
    advice: { type: "string" },
  },
  required: ["is_catch", "species", "scientific_name", "confidence", "key_features", "alternatives", "advice"],
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (status: number, error: string, code: string) => json({ error, code }, status);

const MAX_IMAGE_B64 = 3_000_000; // about 2.2 MB of JPEG; the app sends ~1024 px photos

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "Use POST.", "method");

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Who is asking? Only signed-in family.
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await admin.auth.getUser(token);
  const userId = who?.user?.id;
  if (!userId) return fail(401, "Sign in to use fish ID.", "auth");

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return fail(503, "Fish ID isn’t switched on yet. Ask whoever runs the app to add the AI key.", "no_key");

  let body: { image?: string; where?: string; month?: string };
  try {
    body = await req.json();
  } catch {
    return fail(400, "Bad request.", "body");
  }
  const image = typeof body.image === "string" ? body.image.replace(/^data:image\/\w+;base64,/, "") : "";
  if (!image) return fail(400, "No photo was sent.", "no_image");
  if (image.length > MAX_IMAGE_B64) return fail(413, "That photo is too big. Try another.", "too_big");
  const where = typeof body.where === "string" ? body.where.slice(0, 120) : "";
  const month = typeof body.month === "string" ? body.month.slice(0, 20) : "";

  // Limits: switched on, under the monthly cap, under the person's daily limit.
  // If the limits can't be checked, stop rather than run without them.
  const LIMITS_DOWN = "Fish ID can’t check its limits right now. Try again shortly.";
  const { data: settings, error: settingsError } = await admin.from("ai_settings").select("*").eq("id", 1).single();
  if (settingsError || !settings) {
    console.error("ai_settings read failed", settingsError);
    return fail(503, LIMITS_DOWN, "limits_unavailable");
  }
  const cap = Number(settings?.monthly_cap_usd ?? 5);
  const daily = Number(settings?.daily_limit_per_person ?? 15);
  if (!settings.enabled) return fail(503, "Fish ID is switched off for now.", "disabled");

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const dayAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const [monthRows, todayCount] = await Promise.all([
    admin.from("ai_usage").select("cost_usd").gte("created_at", monthStart.toISOString()),
    admin.from("ai_usage").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", dayAgo),
  ]);
  if (monthRows.error || todayCount.error) {
    console.error("ai_usage read failed", monthRows.error ?? todayCount.error);
    return fail(503, LIMITS_DOWN, "limits_unavailable");
  }
  const spent = (monthRows.data ?? []).reduce((s: number, r: { cost_usd: number }) => s + Number(r.cost_usd), 0);
  const usedToday = todayCount.count ?? 0;
  if (spent >= cap) return fail(429, "The family’s fish ID budget for this month is used up. It resets on the 1st.", "month_cap");
  if (usedToday >= daily) return fail(429, `You’ve used your ${daily} fish IDs for today. Try again tomorrow.`, "daily_cap");

  const client = new Anthropic({ apiKey });
  const context = [where && `Caught near ${where}`, month && `in ${month}`].filter(Boolean).join(" ");

  let response;
  try {
    response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } },
            { type: "text", text: `What is this catch?${context ? ` ${context}.` : ""}` },
          ],
        },
      ],
    });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return fail(503, "The AI key isn’t working. Ask whoever runs the app to check it.", "bad_key");
    if (e instanceof Anthropic.RateLimitError) return fail(429, "The AI is busy. Try again in a minute.", "rate_limit");
    if (e instanceof Anthropic.BadRequestError) return fail(400, "The AI couldn’t read that photo. Try another.", "bad_request");
    if (e instanceof Anthropic.APIError) return fail(502, "The AI service had a problem. Try again shortly.", "api_error");
    return fail(502, "Couldn’t reach the AI service. Try again shortly.", "network");
  }

  const price = PRICES[response.model] ?? PRICE_UNKNOWN;
  const inTok = (response.usage.input_tokens ?? 0) + (response.usage.cache_creation_input_tokens ?? 0) + (response.usage.cache_read_input_tokens ?? 0);
  const outTok = response.usage.output_tokens ?? 0;
  const cost = (inTok * price.input + outTok * price.output) / 1_000_000;

  let result: Record<string, unknown> | null = null;
  if (response.stop_reason !== "refusal") {
    const text = response.content.find((b) => b.type === "text");
    try {
      result = text && text.type === "text" ? JSON.parse(text.text) : null;
    } catch {
      result = null;
    }
  }

  const { error: logError } = await admin.from("ai_usage").insert({
    user_id: userId,
    model: response.model,
    input_tokens: inTok,
    output_tokens: outTok,
    cost_usd: cost,
    species: result && typeof result.species === "string" ? result.species.slice(0, 80) : null,
  });
  if (logError) console.error("ai_usage insert failed", logError);

  if (!result) return fail(502, "The AI couldn’t identify that one. Try a clearer photo.", "no_result");
  return json({
    result,
    usage: { usedToday: usedToday + 1, dailyLimit: daily, monthSpentUsd: Number((spent + cost).toFixed(4)), monthCapUsd: cap },
  });
});
