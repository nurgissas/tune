import { createClient } from "jsr:@supabase/supabase-js@2";
import { deepseek, json, preflight } from "../_shared/util.ts";

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  let body: { slug?: unknown; question?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const slug = typeof body?.slug === "string" ? body.slug.trim() : "";
  const question = typeof body?.question === "string" ? body.question.trim() : "";
  if (!slug || slug.length > 64) return json({ error: "slug is required" }, 400);
  if (question.length < 1 || question.length > 500) {
    return json({ error: "question must be 1-500 characters" }, 400);
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data: row, error } = await supabase
    .from("profiles")
    .select("profile")
    .eq("slug", slug)
    .maybeSingle();
  if (error) return json({ error: "Failed to load profile" }, 500);
  if (!row) return json({ error: "Profile not found" }, 404);

  try {
    const [plain, tuned] = await Promise.all([
      deepseek([{ role: "user", content: question }], { maxTokens: 400 }),
      deepseek(
        [{ role: "system", content: row.profile }, { role: "user", content: question }],
        { maxTokens: 400 },
      ),
    ]);
    return json({ plain, tuned });
  } catch (e) {
    console.error(e);
    const timeout = e instanceof DOMException && (e.name === "TimeoutError" || e.name === "AbortError");
    return json({ error: timeout ? "AI provider timed out" : "AI provider error" }, timeout ? 504 : 502);
  }
});
