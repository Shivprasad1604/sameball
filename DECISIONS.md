# Decisions

Choices made where the brief was ambiguous. The rule for every call: **protect the fan from spoilers, never show a wrong fact.**

## Environment

- **Node.js 26 LTS** was installed (portable, user folder) because the machine had no Node. **Next.js is pinned to 15.5** as the brief asks, even though newer majors exist.
- **Run the tests from the lowercase `c:` path (PowerShell, or `cd c:/...`).** Git Bash reports the drive as `C:`, and Vitest then loads two copies of itself on Windows ("Cannot read properties of undefined (reading 'config')"). This is an environment quirk, not a code problem.
- **Never run `next build` while `next dev` is running in the same folder.** Both use `.next/`, so the dev server starts serving 404s for its chunks. Stop the dev server first.
- `@types/node` is on v24 because Vitest 5 requires ≥ 22.

## Data

- **The demo data is generated, not hand-typed.** `npm run data:build` (`scripts/build-data.ts`) simulates strike rotation and the running score from a ball-by-ball script, so every `scoreAfter`, striker and timestamp is consistent. It also asserts the story beats (12 needed off the last over, the fifty in over 18, India win).
- **31 deliveries, not 32.** A wide in over 18 was removed so Hardik keeps the strike for the last over. The brief says "≈ 32".
- **Hardik's fifty comes with a four at 18.3.** The brief only asks for a fifty in over 18.
- **Ball ids for extras** have a suffix (`16.5wd`). The legal re-bowl keeps the plain id (`16.5`).
- **The `single` tag means "1–3 runs off the bat".** The brief's tag list has no separate "two".
- **Ad breaks are stored in content time** (the fan playhead `P`), not wall time. A break then covers the same deliveries whatever the fan's delay (the streaming replace break always covers 17.5–18.1).
- **`stoppage.durationSec` can be null**, which means the resume time is unknown and the UI says so.
- **Review evidence can be null.** The DRS card then shows "Ball-tracking details not available yet."
- **Real player names appear only in the demo data files.** Each file is labelled as demo, and player stats carry `"source": "demo dataset"` with invented numbers.

## Timeline engine

- **An anchor the author could not have seen yet is ignored.** If the AI anchors a message to a ball whose `t` is after `writtenAt − authorDelay`, the anchor must be wrong, so the engine treats the message as low confidence (rule 3).
- **Anchored non-spoilers also wait for their ball.** Rule 1 applies whenever the AI anchors with confidence ≥ 0.6, whether or not the message is a spoiler. A low-confidence message with a non-null anchor is treated as unsure and gated by rule 3.
- **Messages awaiting annotation are held** (rule 4). The viewer's own messages are the only exception.
- **During a replace ad**, balls from the ad's start onwards stay hidden, and so do messages about them. They are released only after the ad ends, when the recap has shown those balls.
- **Release order** is by the gating ball's time, then by writing time. Immediately releasable messages come first.
- **Hot window (safety net for missed anchors).** A message written within 25 s (author time) of a high-impact ball (wicket, six, boundary, dropped catch, milestone, review, result) is held until the viewer has seen that ball, even if the classifier called it general chat. A fallback or AI miss then costs a short delay, never a spoiler. The whole-match test runs with zero leaks.
- **The match keeps running for 150 s after the result** (`END_T = result.t + 150`), so even a fan 120 s behind sees the finish.
- **Delay measurement in the demo is simulated.** The sync screen plays a simulated TV whose true delay is hidden; the fan taps on the ball and we measure the gap. A real product would use audio fingerprinting (README, "what changes in production").

## AI (Phase 3)

- **Models come from the environment.** `AI_FAST_MODEL` defaults to `claude-haiku-5-5` (anchoring, recaps, Ears On, nudges); `AI_SMART_MODEL` defaults to `claude-sonnet-5-5` (Banter Referee, DRS). These are the brief's choices.
- **Request settings.** Every call uses structured outputs (`messages.parse` with a Zod schema) and `effort: "low"`, because these are short classification and writing tasks with a 4 s / 8 s budget. The fast model also runs with thinking disabled. Schemas have no numeric bounds (structured outputs ignore them); we clamp after parsing.
- **Retries are ours, not the SDK's.** The SDK's automatic retries are off. We retry once on invalid JSON only. Timeouts, 429s, server errors and refusals go straight to the labelled fallback, because a fan waiting longer is worse than a rule-based answer.
- **No server-side model fallback on refusal.** A refusal goes to our own rule-based fallback, which is labelled and deterministic, instead of a second model.
- **Safety net on top of the model.** If the rule-based classifier is confident (≥ 0.6) that a message is a spoiler, it stays a spoiler even when the model says otherwise. We would rather hold a message than leak one. `npm run eval:ai` reports the model with and without this net.
- **The model only sees what the author saw.** Each message lists its last 6 seen deliveries plus up to 6 earlier big moments (so "that LBW earlier" can be anchored). An anchor outside that list becomes "unsure" (confidence ≤ 0.4) and is held.
- **Claim rewrites go through the fact guard.** If the model's rewrite has a number that isn't in the fan's message or names an unknown person, we keep the fan's own words as the claim.
- **Profanity is flagged by the word list as well as the model**, so a toxic line can't slip through on a model miss.
- **Only ids and text are sent.** No author names, fan profiles or device data reach the API.
- **Cache key = message text + the latest ball the author had seen.** The same words at the same point in the match get the same answer. In-memory LRU (2,000 entries) per server instance.
- **Rate limit: 30-request burst, then 1 per second per IP**, in memory. Over the limit, the route answers with the fallback instead of an error, so chat never stalls.
- **Pre-generated anchors.** `npm run pregen` writes `data/generated/anchors.json`. If at least 90% of messages were answered by the model it is marked `"generatedBy": "ai"` and the app plays the scripted chat from it. With no key it writes the fallback and marks `"generatedBy": "fallback"`; the app then anchors bot messages live (if the server has a key) or in the browser.
- **The fallback scores very well on the scripted chat (96.9% spoiler recall), but that is in-sample:** its lexicon was written alongside this chat. Expect lower recall on unseen chat; the hot window and the safety net cover the gap.
- **The fact guard's name check is heuristic.** It flags capitalised words that are neither known names nor common cricket words, plus a list of famous cricketers not in the demo squads. Hindi number words are understood from 0 to 20 and the tens up to 90; other Hindi numbers are not read (a miss, never a false alarm).
- **The Debug Drawer opens with D or from Settings** (phones have no keyboard).
