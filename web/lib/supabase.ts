import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

export const supabase = createClient(url || "https://placeholder.supabase.co", key || "placeholder");

export type Question = {
  id: number;
  trait: string;
  prompt: string;
  option_a: string;
  option_b: string;
  trait_a: string;
  trait_b: string;
  sort: number;
  persona_a: string | null;
  persona_b: string | null;
  chip_a: string | null;
  chip_b: string | null;
  section: string | null;
};

export type Profile = {
  id: string;
  slug: string;
  title: string;
  profile: string;
  choices: unknown;
  context?: QuizContext | null;
  created_at: string;
};

export type QuizContext = {
  uses: string[];
  level: string;
  project?: string;
  role?: string;
  language?: string;
  target?: string;
  stack?: string;
  rules?: string;
};

export const clean = (s: string | null | undefined) => (s ?? "").replace(/\*\*/g, "");

/** Invoke an edge function and surface `{ error }` bodies as readable messages. */
export async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let msg = error.message || "Something went wrong";
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === "function") {
      try {
        const j = await ctx.json();
        if (j?.error) msg = j.error;
      } catch {}
    }
    throw new Error(msg);
  }
  if (data && typeof data === "object" && "error" in data && (data as { error?: string }).error) {
    throw new Error((data as { error: string }).error);
  }
  return data as T;
}
