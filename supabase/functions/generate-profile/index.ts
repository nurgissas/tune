import { createClient } from "jsr:@supabase/supabase-js@2";
import { deepseek, json, preflight } from "../_shared/util.ts";

interface Choice {
  question_id: number;
  pick: "a" | "b";
}

const FALLBACK_RULES: Record<string, string> = {
  "Short & to the point": "- Keep answers short and to the point, ideally under 100 words.",
  "Detailed & thorough": "- Give detailed, thorough answers that cover the important nuances.",
  "Casual & friendly": "- Use a casual, friendly, conversational tone.",
  "Formal & professional": "- Use a formal, professional tone.",
  "Concrete examples": "- Illustrate every explanation with a concrete, real-world example.",
  "Concepts & theory": "- Focus on underlying concepts and principles rather than examples.",
  "Bullet points": "- Structure answers as bullet points whenever possible.",
  "Flowing paragraphs": "- Write in flowing prose paragraphs instead of bullet lists.",
  "With emojis": "- Sprinkle in relevant emojis to keep things lively.",
  "No emojis": "- Never use emojis.",
  "Answer first": "- Lead with the direct answer, then add supporting context.",
  "Context first": "- Give brief context first, then build up to the answer.",
  "Beginner-friendly": "- Explain in plain language for a beginner; avoid jargon.",
  "Expert & technical": "- Assume expert knowledge; use precise technical terminology.",
  "Asks clarifying questions": "- If my request is ambiguous, ask one clarifying question before answering.",
  "Just answers": "- Don't ask clarifying questions; make reasonable assumptions and answer.",
};

function validate(body: unknown): Choice[] | string {
  const choices = (body as { choices?: unknown })?.choices;
  if (!Array.isArray(choices) || choices.length < 1 || choices.length > 8) {
    return "choices must be an array of 1-8 items";
  }
  const seen = new Set<number>();
  for (const c of choices) {
    if (!c || !Number.isInteger(c.question_id) || (c.pick !== "a" && c.pick !== "b")) {
      return "each choice needs integer question_id and pick 'a' or 'b'";
    }
    if (seen.has(c.question_id)) return "duplicate question_id";
    seen.add(c.question_id);
  }
  return choices.map((c) => ({ question_id: c.question_id, pick: c.pick }));
}

function randomSlug(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function fallback(labels: string[]): { title: string; profile: string } {
  const lines = labels.map((l) => FALLBACK_RULES[l] ?? `- Prefer: ${l}.`);
  if (lines.length < 5) lines.push("- Be accurate; say so when you're unsure.");
  return { title: "The Tuned Thinker", profile: lines.join("\n") };
}

async function generate(labels: string[]): Promise<{ title: string; profile: string }> {
  const system =
    'You write custom instructions for AI assistants. Respond ONLY with a JSON object: {"title": string, "profile": string}. ' +
    '"title" is a fun 2-4 word archetype name for this user, like "The Busy Builder". ' +
    '"profile" is 5-8 lines, each an imperative instruction starting with "- " (e.g. "- Keep answers under 100 words."), separated by newlines, written to the AI in second person. No preamble, no headings.';
  const user = `The user prefers AI answers that are:\n${labels.map((l) => `- ${l}`).join("\n")}`;
  const raw = await deepseek(
    [{ role: "system", content: system }, { role: "user", content: user }],
    { maxTokens: 500, jsonMode: true },
  );
  const match = raw.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(match ? match[0] : raw);
  let profile = parsed?.profile;
  if (Array.isArray(profile)) profile = profile.map((l: string) => (l.startsWith("-") ? l : `- ${l}`)).join("\n");
  const title = typeof parsed?.title === "string" ? parsed.title.trim().slice(0, 60) : "";
  if (typeof profile !== "string" || !profile.trim() || !title) throw new Error("bad LLM shape");
  return { title, profile: profile.trim() };
}

Deno.serve(async (req) => {
  const early = preflight(req);
  if (early) return early;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON body" }, 400);
  }
  const choices = validate(body);
  if (typeof choices === "string") return json({ error: choices }, 400);

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: questions, error: qErr } = await supabase
    .from("questions")
    .select("id, trait_a, trait_b, sort")
    .in("id", choices.map((c) => c.question_id));
  if (qErr) return json({ error: "Failed to load questions" }, 500);

  const byId = new Map(questions!.map((q) => [q.id, q]));
  const labels: string[] = [];
  for (const c of choices) {
    const q = byId.get(c.question_id);
    if (!q) return json({ error: `Unknown question_id ${c.question_id}` }, 400);
    labels.push(c.pick === "a" ? q.trait_a : q.trait_b);
  }

  let result: { title: string; profile: string };
  try {
    result = await generate(labels);
  } catch (e) {
    console.error("LLM failed, using fallback:", e);
    result = fallback(labels);
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = randomSlug();
    const { error } = await supabase
      .from("profiles")
      .insert({ slug, title: result.title, profile: result.profile, choices });
    if (!error) return json({ slug, ...result });
    if (error.code !== "23505") {
      console.error(error);
      return json({ error: "Failed to save profile" }, 500);
    }
  }
  return json({ error: "Failed to allocate slug" }, 500);
});
