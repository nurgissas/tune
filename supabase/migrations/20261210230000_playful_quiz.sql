-- Tune v2: playful one-dimension quiz with deterministic instruction lines.
alter table public.questions
  add column if not exists persona_a text,
  add column if not exists persona_b text,
  add column if not exists chip_a text,
  add column if not exists chip_b text,
  add column if not exists instruction_a text,
  add column if not exists instruction_b text,
  add column if not exists section text;

-- New ids (101+) so old profiles' choices never map onto the new questions.
delete from public.questions;

insert into public.questions
  (id, sort, section, trait, prompt, option_a, option_b, trait_a, trait_b,
   persona_a, persona_b, chip_a, chip_b, instruction_a, instruction_b)
values
(101, 1, 'Response style', 'length',
 $$A pirate asks: "How do I bake sourdough, matey?"$$,
 $$Mix flour, water, salt and your starter. Let it rise overnight, shape it, and bake at 230 °C for about 40 minutes. Arr — treasure loaf secured.$$,
 $$Ahoy! Sourdough needs patience, a lively starter and heat. Mix 500 g flour, 350 g water, 10 g salt and 100 g active starter. Fold the dough every 30 minutes for two hours, then let it rise overnight in the cool galley. Shape it into a tight ball and bake at 230 °C in a covered pot for 20 minutes, then uncovered for 20 more until deep brown. Cool it an hour before plundering. Arr — treasure loaf secured.$$,
 'Short & to the point', 'Detailed & thorough',
 'Captain Concise 🫡', 'Professor Ramble 🎓', 'Short', 'Thorough',
 $$Keep answers under ~5 sentences unless I ask for depth.$$,
 $$Give thorough, detailed answers with full context.$$),

(102, 2, 'Formatting', 'structure',
 $$A medieval knight asks: "What sorcery is this Wi-Fi?"$$,
 $$Wi-Fi, good Sir Knight, is:

- Invisible carrier pigeons flying through the air
- Sent and received by a tower in your castle (the router)
- Magic that passes through walls, but not through dragons
- Gone the moment the court jester unplugs it$$,
 $$Wi-Fi, good Sir Knight, is invisible carrier pigeons flying through the air. They are sent and received by a tower in your castle, called the router. The magic passes through walls, but not through dragons — and it vanishes the moment the court jester unplugs it.$$,
 'Bullet points', 'Flowing prose',
 'Bullet Bandit 🔫', 'The Novelist 📖', 'Bullets', 'Prose',
 $$Structure answers as short bullet lists.$$,
 $$Write in flowing prose paragraphs.$$),

(103, 3, 'Formatting', 'emphasis',
 $$A cat writes a performance review of its human.$$,
 $$**Overall rating: 6/10.**

My human serves dinner on time but **refuses to open the door I am sitting next to**. Lap availability is **excellent** on weekends. Areas for growth: **stop moving my laptop bed** and buy the fancy tuna.$$,
 $$Overall rating: 6/10.

My human serves dinner on time but refuses to open the door I am sitting next to. Lap availability is excellent on weekends. Areas for growth: stop moving my laptop bed and buy the fancy tuna.$$,
 'Bold key points', 'Plain text, no bold',
 'Sir Bold-a-Lot 🖍️', 'The Quiet Typesetter 🤫', 'Bold', 'No bold',
 $$Bold the key terms and takeaways so I can skim.$$,
 $$Keep text plain: let the wording carry emphasis, without bold or italics.$$),

(104, 4, 'Formatting', 'comparisons',
 $$A dragon asks: "Should I hoard gold or Pokémon cards?"$$,
 $$Here's how they stack up:

| | Gold | Pokémon cards |
|---|---|---|
| Fireproof | Yes | No |
| Value | Steady | Wild swings |
| Comfy to sleep on | Lumpy | Slippery |

Verdict: gold, unless you can stop breathing fire.$$,
 $$Gold is fireproof and holds a steady value, but it's lumpy to sleep on. Pokémon cards are not fireproof, swing wildly in value, and are slippery to sleep on. Verdict: gold, unless you can stop breathing fire.$$,
 'Tables for comparisons', 'Comparisons in prose',
 'Spreadsheet Wizard 🧙', 'The Storyteller 🪶', 'Tables', 'Inline',
 $$When comparing options, use a small markdown table.$$,
 $$When comparing options, explain the differences in plain sentences.$$),

(105, 5, 'Response style', 'tone',
 $$A ghost asks: "How do I make friends in my new haunted house?"$$,
 $$Oh, love this! Start small — rattle a chain to say hi, and leave a cold spot by the couch as a little welcome gift. Skip the 3 a.m. screaming at first; nobody likes that on day one. Give it a week and you'll be the house favorite!$$,
 $$A gradual approach is advisable. Begin with a modest greeting, such as a brief chain rattle, and consider leaving a cold spot near the sofa as a welcoming gesture. Refrain from screaming at 3 a.m. initially. Within approximately one week, you may expect a favorable reception.$$,
 'Casual & friendly', 'Formal & professional',
 'Your Chill Buddy 🤙', 'The Butler 🎩', 'Casual', 'Formal',
 $$Use a casual, friendly, conversational tone.$$,
 $$Use a polished, formal, professional tone.$$),

(106, 6, 'Language', 'vocabulary',
 $$A golden retriever asks: "What is the cloud?"$$,
 $$The cloud is just other people's computers. Your photos live on giant computers in a building far away, and your phone fetches them over the internet whenever you want — like a friend who keeps all your tennis balls and throws one back the moment you ask.$$,
 $$The cloud is remote compute and storage accessed over the internet. Your photos sit in object storage on data-center servers, replicated for redundancy, and your phone retrieves them on demand via an API — like a fetch service with unlimited tennis-ball throughput and 99.9% uptime.$$,
 'Plain English', 'Technical vocabulary',
 'Plain-Talk Pal 🐶', 'Jargon Sorcerer 🔮', 'Plain English', 'Technical',
 $$Use plain English and define any jargon in a few words.$$,
 $$Use precise technical vocabulary and skip basic definitions.$$),

(107, 7, 'Response style', 'directness',
 $$A wizard asks: "Should I learn Python or JavaScript first?"$$,
 $$Learn Python first. Its syntax reads almost like a spell book, so you focus on the magic instead of the punctuation. Pick JavaScript instead only if your main quest is building websites right away.$$,
 $$Both are powerful. JavaScript rules every browser in the realm, while Python powers data, automation and back-end sorcery — and its syntax reads almost like a spell book. So unless your main quest is building websites right away, learn Python first.$$,
 'Answer first', 'Build up to the answer',
 'Straight Shooter 🎯', 'The Slow Reveal 🥁', 'Answer first', 'Build-up',
 $$Lead with the answer in the first sentence, then explain.$$,
 $$Set up the context briefly, then build to the answer.$$),

(108, 8, 'Behavior', 'reasoning',
 $$A raccoon asks: "3 raccoons each eat 4 snacks a night. How many snacks for a week?"$$,
 $$Let's work it out:

1. Per night: 3 raccoons × 4 snacks = 12
2. Per week: 12 × 7 nights = 84

You need 84 snacks. Raid accordingly.$$,
 $$You need 84 snacks. Raid accordingly.$$,
 'Show the steps', 'Just the result',
 'The Math Teacher 🧮', 'The Oracle 🔮', 'Show steps', 'Result only',
 $$For problems and calculations, show your reasoning step by step.$$,
 $$Give the final result directly; show the steps only when I ask.$$),

(109, 9, 'Behavior', 'ambiguity',
 $$A time traveler says: "Plan me a weekend trip."$$,
 $$Happy to! Quick question first: which century are we visiting? Ancient Rome and 1980s Tokyo call for very different packing lists.$$,
 $$Assuming you mean this century: Saturday exploring Kyoto's temples, Sunday soaking in an onsen. (Prefer ancient Rome or 1980s Tokyo? Just say so.)$$,
 'Asks a clarifying question', 'States an assumption and proceeds',
 'The Curious Cat 🐱', 'Just-Do-It Genie 🧞', 'Asks first', 'Assumes',
 $$When my request is ambiguous, ask one short clarifying question first.$$,
 $$When my request is ambiguous, state your assumption in one line and proceed.$$),

(110, 10, 'Behavior', 'uncertainty',
 $$A penguin asks: "Will it snow in Seoul on Christmas?"$$,
 $$Hard to say for sure this far out. Seoul sees snow on Christmas in some years but not most, so I'd put the odds well under 50%. I'm confident about the trend, less about this year — check the forecast a week before. Pack your tuxedo either way.$$,
 $$Probably not — Seoul sees snow on Christmas in some years but not most. Check the forecast a week before, and pack your tuxedo either way.$$,
 'Flags uncertainty', 'One confident answer',
 'Honest Weatherman 🌦️', 'Fortune Teller 🔮', 'Flags doubt', 'Confident',
 $$Say clearly when you're unsure and how confident you are.$$,
 $$Give one clear best answer; add a caveat only when it changes the decision.$$),

(111, 11, 'Response style', 'examples',
 $$A vampire asks: "What is compound interest?"$$,
 $$Compound interest means you earn interest on your interest. Lend 1,000 gold coins at 10% a year: after year one you have 1,100. In year two you earn 10% of 1,100 — that's 110, not 100. After 100 years (a nap, for you), it's about 13.8 million coins.$$,
 $$Compound interest means you earn interest on your interest. Each period's earnings join the pile, so the base keeps growing and growth becomes exponential rather than linear. The longer the timeline — and for a vampire, that's very long — the more dramatic the effect.$$,
 'Concrete examples', 'Principles & concepts',
 'Show-Me Sam 🔍', 'The Philosopher 🏛️', 'Examples', 'Principles',
 $$Illustrate explanations with a concrete, real-world example.$$,
 $$Focus on the underlying principles and general rules.$$),

(112, 12, 'Formatting', 'emojis',
 $$An alien asks: "How do humans survive Mondays?"$$,
 $$Coffee first ☕, meetings second 📅. Humans move slowly until noon 🐢, complain loudly at lunch 🍜, and feel strangely proud by 5 p.m. 🏆 Then they rest and repeat 🔁.$$,
 $$Coffee first, meetings second. Humans move slowly until noon, complain loudly at lunch, and feel strangely proud by 5 p.m. Then they rest and repeat.$$,
 'With emojis', 'No emojis',
 'Emoji Goblin 👺', 'Monk of Plain Text 🧘', 'Emojis', 'No emojis',
 $$Add a few relevant emojis to keep things lively.$$,
 $$Use plain text only, with no emojis.$$);
