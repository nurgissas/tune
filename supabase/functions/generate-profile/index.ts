import { createClient } from "jsr:@supabase/supabase-js@2";
import { deepseek, json, preflight } from "../_shared/util.ts";

interface Choice {
  question_id: number;
  pick: "a" | "b";
}

interface Context {
  uses: string[];
  level: string;
  project?: string;
  role?: string;
  language?: string;
}

interface Pref {
  trait: string;
  chosen: string;
  rejected: string;
}

const MAX_CHOICES = 20;
const SHORT_MAX = 40;
const PROJECT_MAX = 200;

const FALLBACK_RULES: Record<string, string> = {
  "Short & to the point": "Keep answers short and to the point, ideally under 100 words.",
  "Detailed & thorough": "Give detailed, thorough answers that cover the important nuances.",
  "Casual & friendly": "Use a casual, friendly, conversational tone.",
  "Formal & professional": "Use a formal, professional tone.",
  "Concrete examples": "Illustrate every explanation with a concrete, real-world example.",
  "Concepts & theory": "Focus on underlying concepts and principles rather than examples.",
  "Bullet points": "Structure answers as bullet points whenever possible.",
  "Flowing paragraphs": "Write in flowing prose paragraphs instead of bullet lists.",
  "With emojis": "Sprinkle in a few relevant emojis to keep things lively.",
  "No emojis": "Never use emojis.",
  "Answer first": "Lead with the direct answer, then add supporting context.",
  "Context first": "Give brief context first, then build up to the answer.",
  "Beginner-friendly": "Explain in plain language; define any jargon you use.",
  "Expert & technical": "Assume expert knowledge; use precise technical terminology.",
  "Asks clarifying questions": "If my request is ambiguous, ask one clarifying question before answering.",
  "Just answers": "Don't ask clarifying questions; make reasonable assumptions, state them briefly, and answer.",
};

/** Collapse whitespace/control chars so user text can't inject structure into prompts. */
const tidy = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();

function shortString(v: unknown, field: string, max = SHORT_MAX): string | undefined | Error {
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string") return new Error(`context.${field} must be a string`);
  const s = tidy(v);
  if (s.length > max) return new Error(`context.${field} must be at most ${max} characters`);
  return s || undefined;
}

function validateContext(raw: unknown): Context | null | string {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "object" || Array.isArray(raw)) return "context must be an object";
  const r = raw as Record<string, unknown>;

  let uses: string[] = [];
  if (r.uses !== undefined) {
    if (!Array.isArray(r.uses) || r.uses.length > 10) return "context.uses must be an array of up to 10 strings";
    for (const u of r.uses) {
      const s = shortString(u, "uses[]");
      if (s instanceof Error) return s.message;
      if (s && !uses.includes(s)) uses.push(s);
    }
  }
  uses = uses.slice(0, 10);

  const ctx: Context = { uses, level: "" };
  for (const [field, max] of [["level", SHORT_MAX], ["project", PROJECT_MAX], ["role", SHORT_MAX], ["language", SHORT_MAX]] as const) {
    const s = shortString(r[field], field, max);
    if (s instanceof Error) return s.message;
    if (s) ctx[field] = s;
  }
  return ctx;
}

function validate(body: unknown): { choices: Choice[]; context: Context | null } | string {
  const b = body as { choices?: unknown; context?: unknown } | null;
  const choices = b?.choices;
  if (!Array.isArray(choices) || choices.length < 1 || choices.length > MAX_CHOICES) {
    return `choices must be an array of 1-${MAX_CHOICES} items`;
  }
  const seen = new Set<number>();
  for (const c of choices) {
    if (!c || !Number.isInteger(c.question_id) || (c.pick !== "a" && c.pick !== "b")) {
      return "each choice needs integer question_id and pick 'a' or 'b'";
    }
    if (seen.has(c.question_id)) return "duplicate question_id";
    seen.add(c.question_id);
  }
  const context = validateContext(b?.context);
  if (typeof context === "string") return context;
  return { choices: choices.map((c) => ({ question_id: c.question_id, pick: c.pick })), context };
}

function randomSlug(): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

function languageRule(language?: string): string | null {
  if (!language) return null;
  const l = language.toLowerCase();
  if (l.includes("match")) return "Reply in the same language I write in.";
  if (l.includes("korean") || language.includes("한국어")) return "Always respond in Korean (한국어), even if I write in English.";
  if (l.includes("english")) return "Always respond in English.";
  return `Always respond in ${language}.`;
}

function aboutLines(ctx: Context | null): string[] {
  if (!ctx) return [];
  const lines: string[] = [];
  if (ctx.role) lines.push(`- Role: ${ctx.role}`);
  if (ctx.level) lines.push(`- Level: ${ctx.level}`);
  if (ctx.uses.length) lines.push(`- I mostly use AI for: ${ctx.uses.join(", ")}`);
  if (ctx.project) lines.push(`- Currently working on: ${ctx.project}`);
  return lines;
}

function fallback(prefs: Pref[], ctx: Context | null): { title: string; profile: string } {
  const about = aboutLines(ctx);
  const respond = prefs
    .filter((p) => !/emoji|bullet|paragraph/i.test(p.chosen))
    .map((p) => `- ${FALLBACK_RULES[p.chosen] ?? `Prefer: ${p.chosen}.`}`);
  const lang = languageRule(ctx?.language);
  if (lang) respond.push(`- ${lang}`);
  if (ctx?.level && /beginner/i.test(ctx.level)) respond.push("- Explain steps one at a time and check my understanding.");
  if (ctx?.level && /expert/i.test(ctx.level)) respond.push("- Skip the basics; go straight to the specifics.");
  const formatting = prefs
    .filter((p) => /emoji|bullet|paragraph/i.test(p.chosen))
    .map((p) => `- ${FALLBACK_RULES[p.chosen] ?? `Prefer: ${p.chosen}.`}`);
  formatting.push("- Use headings only for long answers; use code blocks for code and commands.");
  const dont = [
    "- Don't open with filler like \"Great question!\" or restate my question.",
    "- Don't add disclaimers or caveats unless they matter.",
    "- Don't invent facts; say so when you're unsure.",
  ];
  const sections = [
    about.length ? `## About me\n${about.join("\n")}` : "",
    `## How to respond\n${respond.join("\n")}`,
    `## Formatting\n${formatting.join("\n")}`,
    `## Don't\n${dont.join("\n")}`,
  ].filter(Boolean);
  return { title: "The Tuned Thinker", profile: sections.join("\n\n") };
}

const SYSTEM_PROMPT = `You write custom instructions for AI assistants (like a great CLAUDE.md or ChatGPT custom instructions).
Respond ONLY with a JSON object: {"title": string, "profile": string}.

"title": a fun, flattering 2-4 word archetype name for this user, e.g. "The Busy Builder". Plain text, no emoji.

"profile": a Markdown document of 150-300 words, written TO the AI in second person, imperative and specific. Use exactly these sections, in this order:
## About me
(3-5 bullets: role, experience level, current project, what I use AI for. Omit unknown items; never invent details.)
## How to respond
(4-7 bullets: length, tone, structure/order, depth and vocabulary for my level, examples vs theory, clarifying questions, answer language.)
## Formatting
(3-5 bullets: bullets vs prose, headings, tables, bold, code blocks, emoji rules.)
## Don't
(3-5 bullets: concrete things to avoid, tailored to my preferences.)

Rules: every bullet starts with "- " and is one concrete instruction (numbers where useful, e.g. "under 150 words"). Tailor instructions to my uses and project (e.g. coding -> code style/snippet rules; studying -> check understanding). No preamble, no closing line, no title above the sections, no "**" bold markers. Write the profile in English even if answers should be in another language.`;

async function generate(prefs: Pref[], ctx: Context | null): Promise<{ title: string; profile: string }> {
  const about = aboutLines(ctx);
  const lang = languageRule(ctx?.language);
  const user = [
    about.length ? `About the user:\n${about.join("\n")}` : "About the user: (not provided)",
    `Answer language: ${lang ?? "not specified"}`,
    `In side-by-side tests the user preferred:\n${prefs.map((p) => `- ${p.trait}: "${p.chosen}" (over "${p.rejected}")`).join("\n")}`,
  ].join("\n\n");
  const raw = await deepseek(
    [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: user }],
    { maxTokens: 900, jsonMode: true },
  );
  const match = raw.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(match ? match[0] : raw);
  let profile = parsed?.profile;
  if (Array.isArray(profile)) profile = profile.join("\n");
  const title = typeof parsed?.title === "string" ? parsed.title.trim().slice(0, 60) : "";
  if (typeof profile !== "string" || !title) throw new Error("bad LLM shape");
  profile = profile.replace(/\*\*/g, "").trim();
  if (profile.length < 200 || !profile.includes("## ")) throw new Error("profile too short or unstructured");
  return { title, profile: profile.slice(0, 4000) };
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
  const input = validate(body);
  if (typeof input === "string") return json({ error: input }, 400);
  const { choices, context } = input;

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const { data: questions, error: qErr } = await supabase
    .from("questions")
    .select("id, trait, trait_a, trait_b, sort")
    .in("id", choices.map((c) => c.question_id));
  if (qErr) return json({ error: "Failed to load questions" }, 500);

  const byId = new Map(questions!.map((q) => [q.id, q]));
  const prefs: Pref[] = [];
  for (const c of choices) {
    const q = byId.get(c.question_id);
    if (!q) return json({ error: `Unknown question_id ${c.question_id}` }, 400);
    prefs.push({
      trait: q.trait,
      chosen: c.pick === "a" ? q.trait_a : q.trait_b,
      rejected: c.pick === "a" ? q.trait_b : q.trait_a,
    });
  }

  let result: { title: string; profile: string };
  try {
    result = await generate(prefs, context);
  } catch (e) {
    console.error("LLM failed, using fallback:", e);
    result = fallback(prefs, context);
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = randomSlug();
    const { error } = await supabase
      .from("profiles")
      .insert({ slug, title: result.title, profile: result.profile, choices, context });
    if (!error) return json({ slug, ...result });
    if (error.code !== "23505") {
      console.error(error);
      return json({ error: "Failed to save profile" }, 500);
    }
  }
  return json({ error: "Failed to allocate slug" }, 500);
});
