# SAME BALL

**Your screen is 40 seconds behind. Your group chat isn't.**

**Live demo:** https://sameball-eta.vercel.app/demo · Demo script: [PITCH.md](PITCH.md)

A spoiler-safe second screen for live cricket. Every reaction in the room waits until _your_ screen shows the ball it is about, and you get a catch-up when an ad eats part of the match.

> Concept prototype. The match, players' stats, fans and chat are **simulated demo data**. Every match screen says so. No affiliation with any league, broadcaster or fantasy platform.

## The problem

Live cricket streams run anywhere from a few seconds to over a minute behind the ground, and the delay is different for every fan: TV, cable, streaming app or the stadium itself. A shared chat runs on real time, so the fan furthest behind reads "OUTTTT 😭" before the wicket reaches their screen. Ad breaks make it worse, because a streaming ad can replace live balls outright.

## The idea: one timeline per fan

```
ground time T  ──●────────●─────────●──────────▶   (the real match)
                 16.3      17.4      18.1
fan delay d          ╲ 40s
fan playhead P = T − d ●────────●─────────●───▶   (what this fan's screen shows)

message written at T about ball b  →  shown to this fan when P ≥ b.t
```

- AI **anchors** each chat message to the ball it reacts to, and says whether it would spoil that ball.
- The timeline engine (`lib/timeline/`, pure and unit-tested) releases each message per fan at that fan's playhead. Until then it sits in the **vault**, which shows only a count, never the content.
- **Safety nets:** messages still being classified are held; if the AI is unsure, the message is held; anything written in the 25 s after a wicket, six, four, drop, review or the result waits for that ball anyway.

## Features in this build

| Feature                 | What it does                                                                                                                                                                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sync Chat** (`/room`) | Delay sync with a tap test, chat released at your playhead, unlock shimmer and ball chip, score alerts at your moment, composer hint when you'd spoil the room.                                                                                           |
| **Ad Gap Recap**        | When a replace-type ad hides balls, a card lists what you missed (wickets first), the score at your playhead and one reaction from the room. Never anything past your playhead.                                                                           |
| **Ears On** (`/ears`)   | Spoken ball by ball (Web Speech API) in English or Hindi. Start listening, Repeat last ball, Score now. Captions in an `aria-live` region, plus a captions-only option for screen-reader users. Speaks only when a ball reaches your playhead.            |
| **Demo** (`/demo`)      | Two phones, same stream, same delay: a normal chat vs SAME BALL, with "Moments spoiled" counters, a Director Panel (play/pause, speed, jump to LBW / ad break / final over, trigger ad, delay slider, reset), an Ears On tab and an end-of-match summary. |
| **Debug Drawer**        | Press **D**: AI call log (model, latency, tokens, cache, fallback, fact-guard result), your timeline values, accuracy against the labelled chat, event log.                                                                                               |

## AI

- **Providers:** Claude (`ANTHROPIC_API_KEY`: `claude-haiku-5-5` fast, `claude-sonnet-5-5` smart) or Gemini (`GEMINI_API_KEY`: `gemini-flash-lite-latest` fast, `gemini-flash-latest` smart). If both keys are set, Claude is used. Override models with `AI_FAST_MODEL` / `AI_SMART_MODEL`.
- Every call uses structured JSON validated with Zod, one retry on invalid JSON, a 4 s / 8 s timeout, an inputs-hash cache and a per-IP rate limit. The API key stays on the server (`/api/anchor`, `/api/recap`).
- **Never faked:** with no key, or on any failure, a **labelled rule-based fallback** answers (English, Hinglish, Devanagari and emoji lexicon; templates for recaps and spoken lines). The header shows _AI: live_ or _AI: fallback mode_.
- **Pre-generated:** `npm run pregen` writes the scripted chat's anchors, the scripted ad recap and every Ears On line to `data/generated/`, so the demo plays offline.

### Fact guard (`lib/ai/guard.ts`)

Every AI sentence shown to a fan is checked before use:

- every number must exist in the input data (digits, spoken English, Hindi words and Devanagari digits are all read);
- every person named must be in the squads or the fan list;
- every ball id must be in the input, and nothing may be past the fan's playhead.

On failure the template is used instead. The unit tests feed it deliberately wrong AI output.

### Accuracy (`npm run eval:ai`, 239 hand-labelled scripted messages)

| Classifier          | Spoiler precision                | Spoiler recall | Anchor accuracy |
| ------------------- | -------------------------------- | -------------- | --------------- |
| Rule-based fallback | 100.0%                           | 96.9%          | 97.7%           |
| Live model          | run `npm run eval:ai` with a key |                |                 |

The fallback's numbers are in-sample (its lexicon was written alongside this chat), so expect lower recall on new chat. The hot window and the "unsure means hold" rule cover the gap.

## Run locally

```bash
npm install
cp .env.example .env.local   # optional: add ANTHROPIC_API_KEY or GEMINI_API_KEY for live AI
npm run pregen               # optional with a key: AI anchors, recaps, spoken lines
npm run dev                  # http://localhost:3000  (try /demo)
```

Checks: `npm run typecheck`, `npm run lint`, `npm test` (Vitest), `npm run test:e2e` (Playwright; set `BASE_URL` to test a deployment).

**Windows note:** run the tests from a PowerShell prompt, or `cd` into the project with a lowercase `c:` drive path. Git Bash reports the drive as `C:`, and Vitest then loads twice and every test fails.

## Deploy (Vercel)

Import the repo in Vercel (framework: Next.js, no settings needed). It runs in fallback mode as is. For live AI, add `ANTHROPIC_API_KEY` or `GEMINI_API_KEY` (and optionally `AI_FAST_MODEL` / `AI_SMART_MODEL`) in Project → Settings → Environment Variables and redeploy.

## Roadmap (cut from this build, designed in the spec)

- **Stadium Mode:** DRS explainer cards, field-change nudges, stoppage notes, live updates over SSE with backoff and an offline outbox, data saver.
- **Banter Referee:** fact-checks stat claims in chat against the stats file (TRUE / FALSE / MISLEADING / UNVERIFIABLE).
- **Visual Pulse:** big captions and haptic patterns for deaf and hard-of-hearing fans.
- **Pause-type ad cards** in the UI (the engine already supports them), a manual "AD" button, and a Settings page.
- **In production:** a real ball-by-ball feed, audio-fingerprint auto-sync, SCTE-35 ad markers, Redis pub/sub and rate limits, moderation at scale, human-reviewed audio-description templates.

See `DECISIONS.md` for every judgement call.
