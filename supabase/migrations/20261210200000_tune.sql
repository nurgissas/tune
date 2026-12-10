-- Tune: questions + generated AI profiles
create table if not exists public.questions (
  id int primary key,
  trait text not null,
  prompt text not null,
  option_a text not null,
  option_b text not null,
  trait_a text not null,
  trait_b text not null,
  sort int not null
);

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  profile text not null,
  choices jsonb not null,
  created_at timestamptz default now()
);

alter table public.questions enable row level security;
alter table public.profiles enable row level security;

create policy "questions readable" on public.questions
  for select to anon, authenticated using (true);
create policy "profiles readable" on public.profiles
  for select to anon, authenticated using (true);

grant select on public.questions to anon, authenticated;
grant select on public.profiles to anon, authenticated;

insert into public.questions (id, trait, prompt, option_a, option_b, trait_a, trait_b, sort) values
(1, 'length', 'What is an API?',
 $$An API is a set of rules that lets two programs talk to each other. Your app sends a request, the other service sends back data.$$,
 $$An API (Application Programming Interface) is a set of rules that lets two programs talk to each other. Think of it as a contract: your app sends a request in an agreed format, and the other service responds with data or performs an action. For example, a weather app calls a weather API to get forecasts, so it never has to collect the data itself.$$,
 'Short & to the point', 'Detailed & thorough', 1),
(2, 'tone', 'How do I start running?',
 $$Easy! Grab some comfy shoes and start with run-walk intervals: jog 1 minute, walk 2, repeat for 20 minutes. Do that 3 times a week and bump up the running bit each week. You'll be surprised how fast it clicks!$$,
 $$Begin with appropriate footwear and a run-walk interval program: one minute of jogging followed by two minutes of walking, repeated for twenty minutes. Perform this three times per week, gradually increasing the running intervals each week. Consistent progress typically follows within several weeks.$$,
 'Casual & friendly', 'Formal & professional', 2),
(3, 'examples', 'What is compound interest?',
 $$Compound interest means you earn interest on your interest. Put $1,000 in at 10% a year: after year one you have $1,100. In year two you earn 10% on $1,100, so you get $110 instead of $100, ending at $1,210. It snowballs over time.$$,
 $$Compound interest means you earn interest on your interest. Each period, the interest earned is added to the principal, so the base on which future interest is calculated keeps growing. The result is exponential rather than linear growth, which becomes more pronounced the longer the money is invested.$$,
 'Concrete examples', 'Concepts & theory', 3),
(4, 'structure', 'How can I sleep better?',
 $$- Keep a consistent bedtime and wake time
- Avoid screens for 30 minutes before bed
- Cut caffeine after 2 pm
- Keep your bedroom cool and dark
- Get morning sunlight to reset your body clock$$,
 $$Start by keeping a consistent bedtime and wake time, even on weekends. Avoid screens for about 30 minutes before bed and cut caffeine after 2 pm. Keep your bedroom cool and dark, and try to get some sunlight in the morning, which helps reset your body clock.$$,
 'Bullet points', 'Flowing paragraphs', 4),
(5, 'emojis', 'Any tips for staying productive when working from home?',
 $$Set up a dedicated workspace 🖥️ so your brain knows it's work time. Stick to fixed hours ⏰, take short breaks every hour ☕, and close the laptop at the end of the day 🚪 to keep work and home separate.$$,
 $$Set up a dedicated workspace so your brain knows it's work time. Stick to fixed hours, take short breaks every hour, and close the laptop at the end of the day to keep work and home separate.$$,
 'With emojis', 'No emojis', 5),
(6, 'directness', 'Should I learn Python or JavaScript first?',
 $$Learn Python first. Its syntax is cleaner, so you can focus on programming concepts instead of quirks. Pick JavaScript instead only if your main goal is building websites right away.$$,
 $$Both languages are popular and beginner-friendly. JavaScript runs in every browser and powers the web, while Python is used in data science, automation and backend work, with cleaner syntax. Given that most beginners benefit from simpler syntax, I'd recommend learning Python first.$$,
 'Answer first', 'Context first', 6),
(7, 'depth', 'Why is my computer slow?',
 $$Your computer is probably trying to do too many things at once. Too many open apps or browser tabs use up its memory, so it slows down. Try closing programs you aren't using and restarting it.$$,
 $$Likely memory pressure: when RAM is exhausted the OS starts swapping pages to disk, and disk I/O is orders of magnitude slower than RAM. Check memory and CPU usage in Activity Monitor or Task Manager, identify high-RSS processes (often browser tabs), and kill or restart them.$$,
 'Beginner-friendly', 'Expert & technical', 7),
(8, 'follow-ups', 'What laptop should I buy?',
 $$Happy to help! Quick question first: what will you mainly use it for (school, gaming, video editing) and what's your budget? That changes the answer a lot.$$,
 $$For most people, a MacBook Air M-series is a great pick: fast, light, with all-day battery. If you prefer Windows, the Dell XPS 13 or Lenovo ThinkPad X1 Carbon are excellent alternatives.$$,
 'Asks clarifying questions', 'Just answers', 8)
on conflict (id) do nothing;
