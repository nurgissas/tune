"use client";

import type { QuizContext } from "@/lib/supabase";

export const CONTEXT_STEPS = 3;

export const TARGETS = ["ChatGPT", "Claude", "Claude Code / CLAUDE.md", "Cursor", "Copilot", "Not sure"];
const USES = ["Coding", "Writing", "Studying", "Work/Business", "Research", "Everyday life"];
const LEVELS = ["Beginner", "Intermediate", "Expert in my field"];
const ROLES = ["Developer", "Designer", "Student", "Founder", "Marketer", "Other"];
const LANGUAGES = [
  { value: "English", label: "English" },
  { value: "Korean", label: "한국어 (Korean)" },
  { value: "Match my language", label: "Match my language" },
];

export const emptyContext = (): QuizContext => ({ uses: [], level: "" });

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full border px-4 py-2.5 text-[15px] font-medium transition active:scale-[0.97] ${
        on ? "border-accent bg-accent/15 text-white" : "border-white/15 bg-white/[0.03] text-white/75 hover:border-white/30"
      }`}
    >
      {children}
    </button>
  );
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mt-8 first:mt-0">
      <h2 className="text-xl font-semibold leading-snug sm:text-2xl">{children}</h2>
      {hint && <p className="mt-1 text-sm text-white/45">{hint}</p>}
    </div>
  );
}

function NextButton({ disabled, onClick, children = "Next" }: { disabled?: boolean; onClick: () => void; children?: React.ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="mt-10 w-full rounded-2xl bg-accent px-8 py-4 text-lg font-semibold text-black transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40 sm:max-w-xs"
    >
      {children}
    </button>
  );
}

type Props = {
  step: number;
  ctx: QuizContext;
  setCtx: (c: QuizContext) => void;
  onNext: (c?: QuizContext) => void;
};

export function ContextStep({ step, ctx, setCtx, onNext }: Props) {
  if (step === 0) {
    const toggleUse = (u: string) =>
      setCtx({ ...ctx, uses: ctx.uses.includes(u) ? ctx.uses.filter((x) => x !== u) : [...ctx.uses, u] });
    return (
      <div key="ctx0" className="fade-up mt-8">
        <Label hint="We'll format it for that app.">Where will you paste this?</Label>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {TARGETS.map((t) => (
            <Chip key={t} on={ctx.target === t} onClick={() => setCtx({ ...ctx, target: t })}>
              {t}
            </Chip>
          ))}
        </div>
        <Label hint="Pick one or more.">What do you mostly use AI for?</Label>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {USES.map((u) => (
            <Chip key={u} on={ctx.uses.includes(u)} onClick={() => toggleUse(u)}>
              {u}
            </Chip>
          ))}
        </div>
        <NextButton disabled={!ctx.target || !ctx.uses.length} onClick={() => onNext()} />
      </div>
    );
  }

  if (step === 1) {
    return (
      <div key="ctx1" className="fade-up mt-8">
        <Label>How would you describe yourself?</Label>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {LEVELS.map((l) => (
            <Chip key={l} on={ctx.level === l} onClick={() => setCtx({ ...ctx, level: l })}>
              {l}
            </Chip>
          ))}
        </div>
        <Label hint="Optional.">Your role?</Label>
        <div className="mt-4 flex flex-wrap gap-2.5">
          {ROLES.map((r) => (
            <Chip key={r} on={ctx.role === r} onClick={() => setCtx({ ...ctx, role: ctx.role === r ? undefined : r })}>
              {r}
            </Chip>
          ))}
        </div>
        <Label hint="Optional — helps your AI get specific.">What are you working on right now?</Label>
        <input
          value={ctx.project ?? ""}
          onChange={(e) => setCtx({ ...ctx, project: e.target.value.slice(0, 200) })}
          maxLength={200}
          placeholder="a Supabase app for my café"
          className="mt-4 w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3.5 text-base outline-none placeholder:text-white/30 focus:border-accent"
        />
        {ctx.uses.includes("Coding") && (
          <>
            <Label hint="Optional.">Stack or tools?</Label>
            <input
              value={ctx.stack ?? ""}
              onChange={(e) => setCtx({ ...ctx, stack: e.target.value.slice(0, 150) })}
              maxLength={150}
              placeholder="Next.js, Supabase, pnpm"
              className="mt-4 w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3.5 text-base outline-none placeholder:text-white/30 focus:border-accent"
            />
          </>
        )}
        <NextButton disabled={!ctx.level} onClick={() => onNext()} />
      </div>
    );
  }

  return (
    <div key="ctx2" className="fade-up mt-8">
      <Label hint="Optional — copied word for word.">Any always/never rule?</Label>
      <input
        value={ctx.rules ?? ""}
        onChange={(e) => setCtx({ ...ctx, rules: e.target.value.slice(0, 150) })}
        maxLength={150}
        placeholder="Never use semicolons in my code"
        className="mt-4 w-full rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3.5 text-base outline-none placeholder:text-white/30 focus:border-accent"
      />
      <Label hint="Tap to continue.">Answer language?</Label>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {LANGUAGES.map((l) => (
          <button
            key={l.value}
            type="button"
            onClick={() => {
              const next = { ...ctx, language: l.value };
              setCtx(next);
              setTimeout(() => onNext(next), 200);
            }}
            className={`rounded-2xl border px-5 py-4 text-left text-lg font-medium transition active:scale-[0.98] ${
              ctx.language === l.value
                ? "border-accent bg-accent/10"
                : "border-white/10 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.06]"
            }`}
          >
            {l.label}
          </button>
        ))}
      </div>
    </div>
  );
}
