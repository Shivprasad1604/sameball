# SAME BALL 🏏

**Your screen is 40 seconds behind. Your group chat isn't.**

A spoiler-safe second screen for live cricket. Every reaction in the room waits until _your_ screen shows the ball it's about, and when an ad hides part of the match you get a short catch-up.

- **Live app:** https://sameball-eta.vercel.app
- **Two-phone demo:** https://sameball-eta.vercel.app/demo
- **Demo script and submission text:** [PITCH.md](PITCH.md)

> **Concept prototype.** The match, player stats, fans and chat are **simulated demo data**, and every match screen says so. Not affiliated with any league, broadcaster or fantasy platform.

---

## The problem

Live cricket streams run from a few seconds to over a minute behind the ground, and the delay is different for every fan: TV, cable, a streaming app or the stadium. Group chat runs on real time, so the fan who is furthest behind reads "OUTTTT 😭" before the wicket reaches their screen. Ad breaks make it worse, because a streaming ad can replace live balls entirely.

## The idea: one timeline per fan

```
ground time T          ──●────────●─────────●──────────▶  the real match
                         16.3     17.4      18.1
fan delay d = 40s
fan screen P = T − d        ──●────────●─────────●─────▶  what this fan sees

A message about ball b is shown to a fan only when their screen reaches b (P ≥ b.t).
```

1. **AI reads each chat message** and finds the ball it reacts to, and whether it would spoil that ball.
2. **The timeline engine** releases the message to each fan at that fan's own moment of the match. Until then it waits in the **vault**, which shows only a count, never the text.
3. **Safety nets:**
   - a message still being checked is held;
   - if the AI is unsure, the message is held;
   - anything written in the 25 seconds after a wicket, six, four, dropped catch, review or the result waits for that ball anyway.

## Features

- **Sync Chat** (`/room`)
  - A tap test measures your stream delay.
  - Chat, score alerts and reactions arrive at your moment of the match.
  - The chat box warns you before you post something that would spoil it for others.
- **Ad Gap Recap**
  - When an ad replaces live balls, a card shows what you missed (wickets first), the score at your moment and one reaction from the room.
  - It never shows anything past your screen.
- **Ears On** (`/ears`)
  - Ball-by-ball commentary spoken in **English or Hindi** (Web Speech API).
  - Buttons for Start listening, Repeat last ball and Score now.
  - Screen-reader-friendly captions.
  - It never speaks ahead of your screen.
- **Demo** (`/demo`)
  - Two phones, same stream, same delay: a normal chat vs SAME BALL, with "Moments spoiled" counters.
  - A Director Panel: play/pause, speed, jump to LBW / ad break / final over, trigger an ad, a delay slider and reset.
  - An Ears On tab and an end-of-match summary.
- **Banter Referee** 🧑‍⚖️
  - When someone in the chat makes a stat claim ("Jadeja averages 40 against spin"), a badge shows **✅ TRUE / ❌ FALSE / ⚠️ MISLEADING / ❔ UNVERIFIABLE** with the real stat.
  - The fast AI model judges the claim against the stats file.
  - Its explanation must pass the fact guard, and if it disagrees with the rule-based arithmetic check, the arithmetic wins.
  - The rule-based check is also the fallback.
- **Stadium Mode** (`/stadium`) 🏟️
  - For fans at the ground: delay 0, so they see every reaction instantly, and their own messages are held for everyone else.
  - **DRS explainer:** the decision plus each ball-tracking step (pitched, impact, wickets, UltraEdge) from the data, with one plain-English line written by AI and checked by the fact guard. If the AI's line contradicts the data's verdict, the template line is used instead.
  - **Look here** nudges for field changes and bowling changes.
  - **Why has play stopped?** cards for reviews, timeouts and sightscreen delays, with a countdown to resume.
  - Demo buttons jump to the field change, the DRS review and the strategic timeout.
- **Haptics** 📳 (Stadium Mode and Ears On)
  - The phone vibrates when a ball reaches your moment: one tap for runs, two for a four, three for a six, a long buzz for a wicket, short-long for a review, and a celebration for the result.
  - It has an on/off switch and a legend with try-it buttons. It's silently skipped where vibration isn't supported (iPhone, most laptops).
- **Debug Drawer** (press **D**)
  - Every AI call: model, speed, tokens, cache hits, fallback and the fact-guard result.
  - Timeline values and accuracy against the labelled chat.

## AI

The live site runs on **Google Gemini**. **Anthropic Claude** is also supported.

| Provider | Environment variable | Fast model (chat, recaps, spoken lines, referee) | Smart model           |
| -------- | -------------------- | ------------------------------------------------ | --------------------- |
| Gemini   | `GEMINI_API_KEY`     | `gemini-flash-lite-latest`                       | `gemini-flash-latest` |
| Claude   | `ANTHROPIC_API_KEY`  | `claude-haiku-5-5`                               | `claude-sonnet-5-5`   |

If both keys are set, Claude is used. Override the models with `AI_FAST_MODEL` and `AI_SMART_MODEL`.

- **Structured output:** every reply is JSON, checked with Zod. Invalid JSON gets one retry.
- **Fast or nothing:** if the AI is slow (over 4–12 s, depending on the provider and task), rate-limited or down, the app uses its rule-based fallback straight away, so the chat never stalls.
- **Key stays on the server:** the browser only calls `/api/anchor` and `/api/recap`. Each IP address is rate-limited.
- **Never faked:** with no key the app runs a **clearly labelled rule-based fallback** (English, Hinglish, Hindi and emoji word lists, plus templates). The header shows _AI: live_ or _AI: fallback mode_.
- **Cached:** identical requests are answered from a cache.

### Fact guard (`lib/ai/guard.ts`)

Every sentence the AI writes for a fan is checked before it is shown:

- every **number** must appear in the match data (digits, English words, Hindi words and Devanagari digits are all checked);
- every **person** named must be in the squads or the room;
- every **ball** mentioned must exist, and none may be past the fan's screen.

If a check fails, a safe template is shown instead. The unit tests deliberately feed it wrong AI output.

### Accuracy (`npm run eval:ai`, 239 hand-labelled chat messages)

| Classifier                                                                          | Spoiler precision | Spoiler recall | Anchor accuracy |
| ----------------------------------------------------------------------------------- | ----------------- | -------------- | --------------- |
| Rule-based fallback                                                                 | 100.0%            | 96.9%          | 97.7%           |
| Live Gemini (gemini-flash-lite-latest) + safety nets, measured on the deployed site | 94.7%             | **98.4%**      | 96.6%           |

**Live Gemini catches more spoilers** (98.4% recall vs 96.9%). Its lower precision means it holds a few harmless messages a little longer, which is the safe way to be wrong. The model answered 205 of the 239 messages; the rest fell back to the rules (timeouts or the free-tier rate limit).

The fallback's numbers are in-sample: its word lists were written alongside this chat, so expect lower recall on new chat. The "unsure means hold" rule and the 25-second hold after big moments cover the gap.

To re-run: `npm run eval:ai` with a key in `.env.local`, or `EVAL_URL=https://your-site npm run eval:ai` to score a deployed site without a local key.

## Tech stack

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS v4 · Zustand · Zod · Motion · Gemini / Claude APIs · Web Speech API · Vibration API · Vitest (118 unit tests) · Playwright (end-to-end) · Vercel

## Run locally

```bash
git clone https://github.com/Shivprasad1604/sameball.git
cd sameball
npm install
cp .env.example .env.local   # optional: add GEMINI_API_KEY or ANTHROPIC_API_KEY
npm run dev                  # open http://localhost:3000/demo
```

| Command                              | What it does                                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| `npm test`                           | Unit tests (Vitest)                                                                                     |
| `npm run test:e2e`                   | End-to-end demo test (Playwright). Set `BASE_URL` to test a deployed site.                              |
| `npm run typecheck` / `npm run lint` | Type and lint checks                                                                                    |
| `npm run pregen`                     | Pre-writes the AI chat labels, recap and spoken lines into `data/generated/`, so the demo works offline |
| `npm run eval:ai`                    | Prints the accuracy table above                                                                         |

**Windows:** run the tests from PowerShell. In Git Bash, Vitest can load twice because of how the drive letter is written, and then every test fails.

## Deploy on Vercel

1. Import the repo in Vercel. It detects Next.js; no other settings are needed.
2. Optional: add `GEMINI_API_KEY` (or `ANTHROPIC_API_KEY`) under **Settings → Environment Variables**, then redeploy.

Without a key the site works in fallback mode.

## Roadmap

These were designed but cut from this build:

- **Stadium Mode extras:** replay diagrams (pitch map and wagon wheel), live updates over SSE, offline support and a data saver.
- **Visual Pulse:** large captions and screen flashes for deaf and hard-of-hearing fans (haptics are already in).
- **Pause-type ad cards, a manual "AD" button and a Settings page.** The timeline engine already supports pause-type ads.
- **For production:**
  - a real ball-by-ball data feed;
  - automatic delay detection from the stream's audio;
  - broadcast ad markers (SCTE-35);
  - Redis for scale;
  - moderation at scale.

Design decisions are recorded in [DECISIONS.md](DECISIONS.md).
