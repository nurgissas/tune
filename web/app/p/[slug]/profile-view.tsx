"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { supabase, invoke, clean, type Profile, type Question } from "@/lib/supabase";

const DEFAULT_Q = "How do I get better at cooking?";

const PASTE_HINTS = [
  { app: "ChatGPT", where: "Settings → Personalization → Custom instructions" },
  { app: "Claude", where: "Settings → Profile → personal preferences" },
  { app: "Claude Code / CLAUDE.md", where: "save as CLAUDE.md (or AGENTS.md) in your project root" },
  { app: "Cursor", where: "save as a rule in .cursor/rules" },
  { app: "Copilot", where: "save as .github/copilot-instructions.md" },
];

/** Hints with the user's chosen target first. */
const orderedHints = (target?: string) =>
  [...PASTE_HINTS].sort((a, b) => Number(b.app === target) - Number(a.app === target));

/** Short chips from stored choices, e.g. ["Short", "Bullets"]. Skips questions that no longer exist. */
function traitChips(choices: unknown, questions: Pick<Question, "id" | "chip_a" | "chip_b" | "sort">[]): string[] {
  if (!Array.isArray(choices)) return [];
  const byId = new Map(questions.map((q) => [q.id, q]));
  return choices
    .map((c: { question_id?: number; pick?: string }) => {
      const q = byId.get(c?.question_id ?? -1);
      if (!q) return null;
      const label = c.pick === "a" ? q.chip_a : q.chip_b;
      return label ? { label, sort: q.sort } : null;
    })
    .filter((x): x is { label: string; sort: number } => !!x)
    .sort((a, b) => a.sort - b.sort)
    .map((x) => x.label);
}

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(id);
    setTimeout(() => setCopied(null), 1800);
  };
  return { copied, copy };
}

function Skeleton() {
  return (
    <div className="space-y-2.5">
      {[92, 100, 84, 96, 70, 88].map((w, i) => (
        <div key={i} className="skeleton h-3.5" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

export function ProfileView() {
  const { slug } = useParams<{ slug: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [chips, setChips] = useState<string[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const { copied, copy } = useCopy();

  const [question, setQuestion] = useState(DEFAULT_Q);
  const [cmp, setCmp] = useState<{ plain: string; tuned: string } | null>(null);
  const [cmpLoading, setCmpLoading] = useState(false);
  const [cmpError, setCmpError] = useState<string | null>(null);

  useEffect(() => {
    if (!slug) return;
    (async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("slug", slug).maybeSingle();
      if (error) return setStatus("error");
      if (!data) return setStatus("missing");
      setProfile(data as Profile);
      setStatus("ok");
      const { data: qs } = await supabase.from("questions").select("id, chip_a, chip_b, sort");
      if (qs) setChips(traitChips((data as Profile).choices, qs));
    })();
  }, [slug]);

  const compare = async () => {
    const q = question.trim();
    if (!q || cmpLoading) return;
    setCmpLoading(true);
    setCmpError(null);
    setCmp(null);
    try {
      const res = await invoke<{ plain: string; tuned: string }>("compare", { slug, question: q });
      setCmp(res);
    } catch (e) {
      setCmpError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setCmpLoading(false);
    }
  };

  if (status !== "ok" || !profile) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        {status === "loading" ? (
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/10 border-t-accent" />
        ) : (
          <div className="fade-up max-w-sm">
            <p className="text-2xl font-semibold">
              {status === "missing" ? "Profile not found." : "Couldn't load this profile."}
            </p>
            <Link href="/" className="mt-8 inline-block rounded-xl bg-accent px-6 py-3 font-semibold text-black">
              Take the quiz
            </Link>
          </div>
        )}
      </main>
    );
  }

  const text = profile.profile.trim();

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 pb-16 pt-8 sm:px-6">
      <div className="fade-up">
        <Link href="/" className="text-sm font-semibold tracking-tight text-white/60 hover:text-white">
          Tune<span className="text-accent">.</span>
        </Link>
        <p className="mt-10 text-xs uppercase tracking-widest text-accent">Your AI archetype</p>
        <h1 className="mt-2 text-5xl font-semibold leading-[1.05] tracking-tight sm:text-7xl">{clean(profile.title)}</h1>

        {chips.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2">
            {chips.map((c) => (
              <span key={c} className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-sm text-white/75">
                {c}
              </span>
            ))}
          </div>
        )}

        <div className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
          <p className="text-[15px] text-white/70">
            Your custom instructions are ready — {text.split(/\s+/).length} words, {text.length} characters, tuned to how you like answers.
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <button
              onClick={() => copy("profile", text)}
              className="rounded-2xl bg-accent px-8 py-4 text-lg font-semibold text-black transition hover:brightness-110 active:scale-[0.98] sm:flex-1"
            >
              {copied === "profile" ? "Copied!" : "Copy my instructions"}
            </button>
            <button
              onClick={() => copy("share", window.location.href)}
              className="rounded-2xl border border-white/15 px-6 py-4 font-semibold transition hover:bg-white/5 active:scale-[0.98]"
            >
              {copied === "share" ? "Link copied!" : "Share"}
            </button>
          </div>
          <ul className="mt-5 space-y-1.5 text-xs text-white/45">
            {orderedHints(profile.context?.target).map((h, i) => (
              <li key={h.app} className={i === 0 && h.app === profile.context?.target ? "text-white/70" : undefined}>
                <span className="font-semibold text-white/65">{h.app}:</span> {h.where}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <section className="mt-14">
        <h2 className="text-2xl font-semibold sm:text-3xl">See the difference</h2>
        <p className="mt-1 text-sm text-white/50">Same question, plain AI vs. AI tuned to you.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            compare();
          }}
          className="mt-5 flex flex-col gap-3 sm:flex-row"
        >
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={300}
            className="flex-1 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-base outline-none placeholder:text-white/30 focus:border-accent"
            placeholder="Ask anything…"
          />
          <button
            type="submit"
            disabled={cmpLoading || !question.trim()}
            className="rounded-xl bg-accent px-6 py-3 font-semibold text-black transition active:scale-[0.98] disabled:opacity-60"
          >
            {cmpLoading ? "Comparing…" : "Compare"}
          </button>
        </form>

        {cmpError && <p className="mt-4 text-sm text-red-400">{cmpError}</p>}

        {(cmpLoading || cmp) && (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            {[
              { label: "Plain AI", body: cmp?.plain, accent: false },
              { label: "Your AI", body: cmp?.tuned, accent: true },
            ].map((c) => (
              <div
                key={c.label}
                className={`fade-up rounded-2xl border p-5 ${
                  c.accent ? "border-accent/50 bg-accent/[0.06]" : "border-white/10 bg-white/[0.03]"
                }`}
              >
                <p className={`text-xs font-semibold uppercase tracking-widest ${c.accent ? "text-accent" : "text-white/50"}`}>
                  {c.label}
                </p>
                <div className="mt-3">
                  {cmpLoading ? (
                    <Skeleton />
                  ) : (
                    <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-white/85">{clean(c.body)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="mt-14 text-center">
        <Link href="/" className="text-sm text-white/60 underline-offset-4 hover:text-white hover:underline">
          Take the quiz →
        </Link>
      </div>
    </main>
  );
}
