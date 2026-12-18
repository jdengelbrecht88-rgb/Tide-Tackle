// Tide & Tackle: phone notifications for the family feed.
//
// POST { action: "key" }               -> { publicKey } for subscribing a phone
// POST { action: "test" }              -> sends a test to the caller's own phones
// POST { action: "post", postId }      -> tells everyone else about a new post
//
// Only signed-in family can call it. A post is announced once (posts.notified_at),
// only by its author, and only while it's new, so edits never notify again.
// The push key pair is made on first use and kept in public.push_keys, which
// only this function (service role) can read.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { generateVapidKeys, sendPush, type VapidKeys } from "./webpush.ts";

const SUBJECT = "https://jdengelbrecht88-rgb.github.io/Tide-Tackle/";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const fail = (status: number, error: string) => json({ error }, status);

type Admin = ReturnType<typeof createClient>;

async function vapidKeys(admin: Admin): Promise<VapidKeys> {
  const read = async () => {
    const { data, error } = await admin.from("push_keys").select("public_key, private_jwk").eq("id", 1).maybeSingle();
    if (error) throw error;
    return data ? { publicKey: data.public_key as string, privateJwk: data.private_jwk as JsonWebKey } : null;
  };
  const have = await read();
  if (have) return have;
  const fresh = await generateVapidKeys();
  // If two calls race, the first insert wins and both read it back.
  await admin.from("push_keys").insert({ id: 1, public_key: fresh.publicKey, private_jwk: fresh.privateJwk });
  const saved = await read();
  if (!saved) throw new Error("couldn't save push keys");
  return saved;
}

interface SubRow { id: string; user_id: string; endpoint: string; p256dh: string; auth: string }

async function deliver(admin: Admin, subs: SubRow[], message: Record<string, unknown>, vapid: VapidKeys) {
  // One phone may be listed twice (two people signed in on it): send once.
  const unique = [...new Map(subs.map((s) => [s.endpoint, s])).values()];
  const results = await Promise.all(unique.map((s) => sendPush(s, message, vapid, SUBJECT)));
  const gone = results.filter((r) => r.gone).map((r) => r.endpoint);
  if (gone.length) await admin.from("push_subscriptions").delete().in("endpoint", gone);
  const sent = results.filter((r) => r.status >= 200 && r.status < 300).length;
  const failed = results.filter((r) => !r.gone && (r.status < 200 || r.status >= 300));
  if (failed.length) console.error("push failures", failed.map((f) => f.status));
  return { sent, removed: gone.length, failed: failed.length };
}

const article = (word: string) => (/^[aeiou]/i.test(word) ? "an" : "a");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail(405, "Use POST.");

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: who } = await admin.auth.getUser(token);
  const userId = who?.user?.id;
  if (!userId) return fail(401, "Sign in first.");

  let body: { action?: string; postId?: string };
  try {
    body = await req.json();
  } catch {
    return fail(400, "Bad request.");
  }

  try {
    const vapid = await vapidKeys(admin);

    if (body.action === "key") return json({ publicKey: vapid.publicKey });

    if (body.action === "test") {
      const { data, error } = await admin.from("push_subscriptions").select("*").eq("user_id", userId);
      if (error) throw error;
      if (!data?.length) return fail(404, "This phone isn’t set up for notifications yet.");
      const r = await deliver(admin, data as SubRow[], {
        title: "Tide & Tackle 🎣",
        body: "Notifications are working. You’ll hear about new family catches.",
        url: "#/family",
        tag: "tt-test",
      }, vapid);
      return json(r);
    }

    if (body.action === "post") {
      const postId = String(body.postId ?? "");
      if (!/^[0-9a-f-]{36}$/i.test(postId)) return fail(400, "Bad post id.");
      // Claim the post: only its author, only once, only while it's new.
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { data: post, error } = await admin
        .from("posts")
        .update({ notified_at: new Date().toISOString() })
        .eq("id", postId)
        .eq("user_id", userId)
        .is("notified_at", null)
        .gte("created_at", since)
        .select("id, species, length_cm, spot_name, area, caption")
        .maybeSingle();
      if (error) throw error;
      if (!post) return json({ sent: 0, skipped: true });

      const [{ data: profile }, { data: subs, error: subsError }] = await Promise.all([
        admin.from("profiles").select("display_name").eq("user_id", userId).maybeSingle(),
        admin.from("push_subscriptions").select("*").neq("user_id", userId),
      ]);
      if (subsError) throw subsError;
      const name = (profile?.display_name as string | undefined) ?? "Someone in the family";
      const species = String(post.species);
      const where = (post.spot_name as string | null) ?? (post.area as string | null);
      const bits = [post.length_cm != null ? `${Number(post.length_cm)} cm` : null, where].filter(Boolean).join(" · ");
      const caption = post.caption ? `“${String(post.caption).slice(0, 80)}”` : "";
      const r = await deliver(admin, (subs ?? []) as SubRow[], {
        title: `${name} caught ${article(species)} ${species} 🎣`,
        body: [bits, caption].filter(Boolean).join("\n") || "New catch in the family feed.",
        url: "#/family",
        tag: `post-${post.id}`,
      }, vapid);
      return json(r);
    }

    return fail(400, "Unknown action.");
  } catch (e) {
    console.error("push function error", e);
    return fail(500, "Notifications had a problem. Try again shortly.");
  }
});
