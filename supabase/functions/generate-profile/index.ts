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
  target?: string;
  stack?: string;
  rules?: string;
}

/** One picked pole of a quiz dimension. */
interface Pick {
  section: string;
  sort: number;
  persona: string;
  instruction: string;
}

const MAX_CHOICES = 20;
const SHORT_MAX = 40;
const PROJECT_MAX = 200;
const FREE_MAX = 150;
/** ChatGPT custom-instructions boxes cap at ~1,500 chars; leave headroom. */
const PLAIN_LIMIT = 1400;

const SECTION_ORDER = ["Response style", "Formatting", "Language", "Behavior"];
/** Sections dropped first when a plain (chat app) profile is over the limit. */
const DROP_ORDER = ["Behavior", "About me", "Language", "Formatting"];
const FILE_TARGETS = /claude code|claude\.md|agents|cursor|copilot/i;

/** Collapse whitespace/control chars so user text can't inject structure. */
const tidy = (s: string) => s.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
const stripEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").trim();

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

  const uses: string[] = [];
  if (r.uses !== undefined) {
    if (!Array.isArray(r.uses) || r.uses.length > 10) return "context.uses must be an array of up to 10 strings";
    for (const u of r.uses) {
      const s = shortString(u, "uses[]");
      if (s instanceof Error) return s.message;
      if (s && !uses.includes(s)) uses.push(s);
    }
  }

  const ctx: Context = { uses, level: "" };
  const fields = [
    ["level", SHORT_MAX], ["project", PROJECT_MAX], ["role", SHORT_MAX], ["language", SHORT_MAX],
    ["target", SHORT_MAX], ["stack", FREE_MAX], ["rules", FREE_MAX],
  ] as const;
  for (const [field, max] of fields) {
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
  if (l.includes("match")) return "Reply in the language I write in.";
  if (l.includes("korean") || language.includes("한국어")) return "Always reply in Korean (한국어).";
  return `Always reply in ${language}.`;
}

/** Deterministic About-me bullets, used when the LLM is unavailable. */
function fallbackAbout(ctx: Context | null): string[] {
  if (!ctx) return [];
  const lines: string[] = [];
  const level = /expert/i.test(ctx.level) ? "expert" : ctx.level.toLowerCase();
  const role = ctx.role && ctx.role !== "Other" ? ctx.role.toLowerCase() : "";
  if (level || role) {
    const who = [level, role || "user"].filter(Boolean).join(" ");
    lines.push(`I'm ${/^[aeiou]/.test(who) ? "an" : "a"} ${who}.`);
  }
  if (ctx.project) lines.push(`I'm currently working on ${ctx.project}.`);
  if (ctx.uses.length) lines.push(`I mostly use AI for ${ctx.uses.map((u) => u.toLowerCase()).join(", ")}.`);
  if (ctx.stack) lines.push(`My stack and tools: ${ctx.stack}.`);
  return lines;
}

function fallbackTitle(picks: Pick[]): string {
  const p = picks.find((x) => x.persona);
  return p ? stripEmoji(p.persona) : "The Tuned Thinker";
}

const SYSTEM_PROMPT = `You help write custom instructions for an AI assistant.
Respond ONLY with a JSON object: {"title": string, "about": string[]}.

"title": a fun 2-4 word archetype name blending the user's persona labels, e.g. "The Concise Novelist". Plain text, no emoji.
"about": one short first-person sentence per given fact, as separate array items, e.g. "I'm an intermediate developer building a Supabase app for my café." Rephrase ONLY the given facts; never add new facts, personality traits or preferences about answer style, formatting, tone or vocabulary. If no facts are given, return []. No markdown.`;

/** About-me must describe the user, never style (style lives only in the deterministic sections). */
const STYLE_WORDS = /\b(answer|repl|respon|concise|short|thorough|detail|bold|bullet|prose|table|jargon|technical|plain|emoji|tone|ramble|stor(y|ies)|format|prefer|like my)/i;

async function llmTitleAndAbout(picks: Pick[], ctx: Context | null): Promise<{ title: string; about: string[] }> {
  const facts = fallbackAbout(ctx);
  const user = [
    `Persona labels: ${picks.map((p) => stripEmoji(p.persona)).filter(Boolean).join(", ")}`,
    `Facts about the user:\n${facts.length ? facts.map((f) => `- ${f}`).join("\n") : "(none)"}`,
  ].join("\n\n");
  const raw = await deepseek(
    [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: user }],
    { maxTokens: 400, jsonMode: true, temperature: 0.6 },
  );
  const match = raw.match(/\{[\s\S]*\}/);
  const parsed = JSON.parse(match ? match[0] : raw);
  const title = typeof parsed?.title === "string" ? stripEmoji(tidy(parsed.title)).replace(/\*/g, "").slice(0, 60) : "";
  if (!title) throw new Error("bad LLM title");
  const about = Array.isArray(parsed?.about)
    ? parsed.about
      .filter((s: unknown): s is string => typeof s === "string")
      .flatMap((s: string) => tidy(s).split(/(?<=[.!?])\s+(?=[A-Z])/))
      .map((s: string) => s.replace(/^[-*•]\s*/, "").replace(/\*/g, "").trim().slice(0, 200))
      .filter((s: string) => s && !STYLE_WORDS.test(s))
      .slice(0, Math.min(5, facts.length))
    : [];
  // If the LLM dropped or polluted any fact, use the deterministic lines instead.
  return { title, about: about.length === Math.min(5, facts.length) ? about : facts };
}

type Section = { name: string; lines: string[] };

function render(sections: Section[], header: string | null): string {
  const body = sections
    .filter((s) => s.lines.length)
    .map((s) => `## ${s.name}\n${s.lines.map((l) => `- ${l}`).join("\n")}`)
    .join("\n\n");
  return header ? `${header}\n\n${body}` : body;
}

function buildProfile(picks: Pick[], about: string[], ctx: Context | null): string {
  const bySection = new Map<string, string[]>();
  for (const p of [...picks].sort((a, b) => a.sort - b.sort)) {
    const name = SECTION_ORDER.includes(p.section) ? p.section : "Behavior";
    bySection.set(name, [...(bySection.get(name) ?? []), p.instruction]);
  }
  const lang = languageRule(ctx?.language);
  if (lang) bySection.set("Language", [...(bySection.get("Language") ?? []), lang]);

  let sections: Section[] = [
    { name: "About me", lines: about },
    ...SECTION_ORDER.map((name) => ({ name, lines: bySection.get(name) ?? [] })),
    { name: "Always", lines: ctx?.rules ? [ctx.rules] : [] },
  ];

  if (ctx?.target && FILE_TARGETS.test(ctx.target)) {
    return render(sections, "# Instructions for AI assistant");
  }
  // Chat apps (ChatGPT / Claude / unsure): plain and short enough for one settings box.
  for (const drop of DROP_ORDER) {
    if (render(sections, null).length <= PLAIN_LIMIT) break;
    sections = sections.filter((s) => s.name !== drop);
  }
  return render(sections, null).slice(0, PLAIN_LIMIT + 100);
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
    .select("id, sort, section, persona_a, persona_b, instruction_a, instruction_b")
    .in("id", choices.map((c) => c.question_id));
  if (qErr) return json({ error: "Failed to load questions" }, 500);

  const byId = new Map(questions!.map((q) => [q.id, q]));
  const picks: Pick[] = [];
  for (const c of choices) {
    const q = byId.get(c.question_id);
    if (!q) return json({ error: `Unknown question_id ${c.question_id}` }, 400);
    const instruction = c.pick === "a" ? q.instruction_a : q.instruction_b;
    if (!instruction) continue;
    picks.push({
      section: q.section ?? "Behavior",
      sort: q.sort,
      persona: (c.pick === "a" ? q.persona_a : q.persona_b) ?? "",
      instruction,
    });
  }

  let title: string;
  let about: string[];
  try {
    ({ title, about } = await llmTitleAndAbout(picks, context));
  } catch (e) {
    console.error("LLM failed, using fallback:", e);
    title = fallbackTitle(picks);
    about = fallbackAbout(context);
  }
  const profile = buildProfile(picks, about, context);

  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = randomSlug();
    const { error } = await supabase
      .from("profiles")
      .insert({ slug, title, profile, choices, context });
    if (!error) return json({ slug, title, profile });
    if (error.code !== "23505") {
      console.error(error);
      return json({ error: "Failed to save profile" }, 500);
    }
  }
  return json({ error: "Failed to allocate slug" }, 500);
});
