"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, invoke, clean, type Question, type QuizContext } from "@/lib/supabase";
import { ContextStep, CONTEXT_STEPS, emptyContext } from "./context-steps";
import { Markdown } from "./markdown";

const FLASH_MS = 700;

type Pick = "a" | "b";
type Stage = "hero" | "context" | "quiz" | "tuning";

function Progress({ step, total, onBack }: { step: number; total: number; onBack: () => void }) {
  return (
    <>
      <div className="flex items-center justify-between text-sm text-white/50">
        <button onClick={onBack} className="py-2 pr-4 hover:text-white">
          ← Back
        </button>
        <span className="tabular-nums">
          {step}/{total}
        </span>
      </div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full rounded-full bg-accent transition-all duration-300"
          style={{ width: `${(step / total) * 100}%` }}
        />
      </div>
    </>
  );
}

export default function Home() {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>("hero");
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [ctxStep, setCtxStep] = useState(0);
  const [ctx, setCtx] = useState<QuizContext>(emptyContext);
  const [idx, setIdx] = useState(0);
  const [picks, setPicks] = useState<Record<number, Pick>>({});
  const [flash, setFlash] = useState<Pick | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    const { data, error } = await supabase.from("questions").select("*").order("sort");
    if (error || !data || data.length === 0) {
      setLoadError(error?.message ?? "No questions yet.");
      return;
    }
    setQuestions(data as Question[]);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch
    load();
  }, [load]);

  const generate = useCallback(
    async (all: Record<number, Pick>, qs: Question[], context: QuizContext) => {
      setStage("tuning");
      setGenError(null);
      try {
        const choices = qs.map((q) => ({ question_id: q.id, pick: all[q.id] }));
        const res = await invoke<{ slug: string }>("generate-profile", { choices, context });
        if (!res?.slug) throw new Error("No profile returned");
        router.push(`/p/${res.slug}`);
      } catch (e) {
        setGenError(e instanceof Error ? e.message : "Something went wrong");
      }
    },
    [router],
  );

  const choose = (p: Pick) => {
    if (!questions || flash) return;
    const q = questions[idx];
    const next = { ...picks, [q.id]: p };
    setPicks(next);
    setFlash(p);
    setTimeout(() => {
      setFlash(null);
      if (idx + 1 >= questions.length) generate(next, questions, ctx);
      else setIdx(idx + 1);
    }, FLASH_MS);
  };

  const back = () => {
    if (idx === 0) {
      setCtxStep(CONTEXT_STEPS - 1);
      setStage("context");
    } else setIdx(idx - 1);
  };

  if (stage === "hero") {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <div className="fade-up max-w-xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/60">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" /> {questions ? `${questions.length + CONTEXT_STEPS} quick taps` : "Quick taps"} · no signup
          </div>
          <h1 className="text-7xl font-semibold tracking-tight sm:text-8xl">
            Tune<span className="text-accent">.</span>
          </h1>
          <p className="mt-5 text-xl text-white/70 sm:text-2xl">30 seconds to make every AI answer your way.</p>
          <p className="mx-auto mt-4 max-w-md text-sm text-white/45">
            Tell us a bit about you, then pick the answers you like better. Get custom instructions for Claude, ChatGPT or Cursor.
          </p>
          <button
            onClick={() => {
              setCtxStep(0);
              setStage("context");
            }}
            disabled={!questions && !loadError}
            className="mt-10 w-full max-w-xs rounded-2xl bg-accent px-8 py-4 text-lg font-semibold text-black transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
          >
            {questions || loadError ? "Start" : "Loading…"}
          </button>
        </div>
      </main>
    );
  }

  if (loadError || !questions) {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        {loadError ? (
          <div className="fade-up max-w-sm">
            <p className="text-2xl font-semibold">We&apos;re still tuning up.</p>
            <p className="mt-3 text-white/60">Couldn&apos;t load the questions. Give it a second and try again.</p>
            <button
              onClick={load}
              className="mt-8 rounded-xl bg-accent px-6 py-3 font-semibold text-black active:scale-[0.98]"
            >
              Retry
            </button>
          </div>
        ) : (
          <p className="text-white/60">Loading…</p>
        )}
      </main>
    );
  }

  if (stage === "tuning") {
    return (
      <main className="flex flex-1 flex-col items-center justify-center px-6 text-center">
        {genError ? (
          <div className="fade-up max-w-sm">
            <p className="text-2xl font-semibold">Hmm, that didn&apos;t work.</p>
            <p className="mt-3 text-white/60">{genError}</p>
            <button
              onClick={() => generate(picks, questions, ctx)}
              className="mt-8 rounded-xl bg-accent px-6 py-3 font-semibold text-black active:scale-[0.98]"
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="fade-up">
            <div className="mx-auto h-14 w-14 animate-spin rounded-full border-4 border-white/10 border-t-accent" />
            <p className="mt-6 text-2xl font-semibold">Tuning your AI…</p>
            <p className="mt-2 text-sm text-white/50">Turning your picks into instructions</p>
          </div>
        )}
      </main>
    );
  }

  const total = CONTEXT_STEPS + questions.length;

  if (stage === "context") {
    return (
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-10 pt-6 sm:px-6">
        <Progress
          step={ctxStep + 1}
          total={total}
          onBack={() => (ctxStep === 0 ? setStage("hero") : setCtxStep(ctxStep - 1))}
        />
        <ContextStep
          step={ctxStep}
          ctx={ctx}
          setCtx={setCtx}
          onNext={() => {
            if (ctxStep + 1 >= CONTEXT_STEPS) {
              setIdx(0);
              setStage("quiz");
            } else setCtxStep(ctxStep + 1);
          }}
        />
      </main>
    );
  }

  const q = questions[idx];
  const cards: { key: Pick; text: string }[] = [
    { key: "a", text: q.option_a },
    { key: "b", text: q.option_b },
  ];
  const persona = flash ? (flash === "a" ? q.persona_a : q.persona_b) : null;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-10 pt-6 sm:px-6">
      <Progress step={CONTEXT_STEPS + idx + 1} total={total} onBack={back} />

      <div key={q.id} className="fade-up mt-8">
        <p className="text-xs uppercase tracking-widest text-white/40">Someone asks AI:</p>
        <h2 className="mt-2 text-2xl font-semibold leading-snug sm:text-3xl">{clean(q.prompt)}</h2>
        <p className="mt-2 text-sm text-white/45">Which answer do you prefer?</p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {cards.map((c) => {
            const chosen = flash === c.key || (!flash && picks[q.id] === c.key);
            return (
              <button
                key={c.key}
                onClick={() => choose(c.key)}
                className={`group rounded-2xl border p-5 text-left transition duration-200 active:scale-[0.99] ${
                  chosen
                    ? "border-accent bg-accent/10"
                    : "border-white/10 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.06]"
                }`}
              >
                <span
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-bold ${
                    chosen ? "bg-accent text-black" : "bg-white/10 text-white/70"
                  }`}
                >
                  {c.key.toUpperCase()}
                </span>
                <div className="mt-3 text-[15px] leading-relaxed text-white/85">
                  <Markdown text={c.text} />
                </div>
              </button>
            );
          })}
        </div>
        <p
          aria-live="polite"
          className={`mt-5 h-8 text-center text-lg font-semibold text-accent transition-opacity duration-200 ${
            persona ? "opacity-100" : "opacity-0"
          }`}
        >
          {persona ? `You picked: ${persona}` : ""}
        </p>
      </div>
    </main>
  );
}
