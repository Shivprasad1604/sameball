# SAME BALL: demo script and submission text

Live: https://sameball-eta.vercel.app · Demo: https://sameball-eta.vercel.app/demo

## 2-minute demo script

**0:00 · Landing page**
> "Your screen is 40 seconds behind. Your group chat isn't. Every fan's stream has a different delay, but the group chat runs on real time, so whoever is furthest behind reads 'OUTTTT' before the wicket happens on their screen."

Click **▶ Watch the demo**.

**0:15 · Two phones**
> "Same stream, same 40-second delay, same room chat. On the left, a normal watch-along chat. On the right, SAME BALL."

Press **Jump to LBW**.
> "The wicket is happening at the ground. The left phone already shows 'OUT' and its 'Moments spoiled' counter goes up. The right phone holds the same message in the vault, which shows only a count. Now the ball arrives on the right phone's screen, and the reactions unlock exactly then. Zero spoilers."

**0:50 · How it works**
> "AI reads each chat message and works out which ball it's about and whether it would spoil it. Each fan has their own timeline, and a message is released only when that fan's screen reaches the ball. If the AI is unsure, the message is held. A fact guard checks every number and name the AI writes against the match data."

**1:10 · Ad break**
Press **Jump to ad break** (or **Trigger ad now**).
> "Streaming ads replace live balls. When the ad ends, SAME BALL shows what you missed: wickets first, the score at your moment, and one reaction from the room. Never anything past your screen."

**1:30 · Ears On**
Click the **🎧 Ears On** tab, then **Start listening**.
> "For blind and low-vision fans: ball-by-ball commentary spoken in English or Hindi, again never ahead of your screen, with captions for screen readers."

**1:50 · Close**
Let the match finish, or press **Jump to final over**, to show the summary card.
> "Same match, two nights. A normal chat spoiled these moments; SAME BALL spoiled none."

Backup: press **D** to open the Debug Drawer, which shows the real AI calls, their speed, and the fact-guard result for each.

## Submission text

**SAME BALL: a spoiler-safe second screen for live cricket**

Live streams run anywhere from a few seconds to over a minute behind the ground, and every fan's delay is different, but group chats run on real time. The fan furthest behind gets spoiled by their own friends.

SAME BALL gives every fan their own timeline. AI reads each chat message, finds the ball it reacts to, and decides whether it would spoil it. The message is then released to each fan only when their screen shows that ball. Until then it waits in a "vault" that shows only a count.

- **Sync Chat:** a tap test measures your delay; reactions, alerts and score updates arrive at your moment.
- **Ad Gap Recap:** when an ad replaces live balls, a short catch-up card lists what you missed, never anything beyond your screen.
- **Ears On:** spoken ball-by-ball in English and Hindi, with captions, for blind and low-vision fans.
- **Trustworthy AI:**
  - Structured output validated with Zod.
  - A fact guard that rejects any number, name or ball the AI writes that isn't in the match data.
  - A labelled rule-based fallback, so the app works even without AI.
  - On 239 hand-labelled chat messages, the fallback alone reached 100% spoiler precision and 96.9% recall.

Built with Next.js, TypeScript, Gemini or Claude, and the Web Speech API, with unit and end-to-end tests. Concept prototype: the match and the chat are simulated demo data.
