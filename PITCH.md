# SAME BALL: demo script and submission text

Live: https://sameball-eta.vercel.app · Demo: https://sameball-eta.vercel.app/demo · Stadium: https://sameball-eta.vercel.app/stadium

## Before you start

- Use a laptop browser (Chrome or Edge), and turn the sound on for Ears On.
- Open the **landing page** in one tab. Don't open `/stadium` yet: it needs a fresh match, so you'll open it in a new tab at 1:30.
- Check that the header says **AI: live**. If it says _fallback mode_, everything still works; just say "running on the rule-based fallback" when you get to the AI part.

## 2½-minute demo script

**0:00 · Landing page**

> "Your screen is 40 seconds behind. Your group chat isn't. Every fan's stream has a different delay, but the group chat runs on real time, so whoever is furthest behind reads 'OUTTTT' before the wicket happens on their screen."

Click **▶ Watch the demo**.

**0:15 · Two phones**

> "Same stream, same 40-second delay, same room chat. On the left, a normal watch-along chat. On the right, SAME BALL."

Press **Jump to LBW**.

> "The wicket is happening at the ground. The left phone already shows 'OUT', and its 'Moments spoiled' counter goes up. The right phone holds the same message in the vault, which shows only a count. Now the ball reaches the right phone's screen, and the reactions unlock exactly then. Zero spoilers."

**0:50 · How it works**

> "AI reads each chat message and works out which ball it's about and whether it would spoil it. Each fan has their own timeline, and a message is released only when that fan's screen reaches the ball. If the AI is unsure, the message is held. On 239 hand-labelled messages, the live model caught 98.4% of spoilers."

**1:05 · Ad break**
Press **Jump to ad break** (or **Trigger ad now**).

> "Streaming ads replace live balls. When the ad ends, SAME BALL shows what you missed: wickets first, the score at your moment, and one reaction from the room. Never anything past your screen."

**1:30 · Stadium Mode and the Banter Referee**
Open **https://sameball-eta.vercel.app/stadium** in a **new tab** and click **4×** in the Demo row.

> "Fans at the ground see every ball live, so they're the fastest in the room. Their messages are held for everyone else. What they're missing is context."

After about 20–25 seconds (talk through the line above while you wait), stat claims appear in the chat with badges (for example "Hardik's strike rate in chases is above 150" → **✅ TRUE · 152.4**).

> "When someone makes a stat claim, the Banter Referee checks it against the stats. The AI writes the verdict, and if it disagrees with the plain arithmetic, the arithmetic wins."

Click **DRS review**. When the countdown ends (keep **4×** on), the DRS card appears.

> "Kohli reviews an LBW. Nobody at the ground hears the commentary, so we explain it: pitched in line, impact in line, wickets umpire's call, so the decision stays. The plain-English line is written by AI and fact-checked against the ball-tracking data. And on an Android phone, wickets, sixes and reviews each have their own vibration."

**2:05 · Ears On**
Go back to the demo tab, click the **🎧 Ears On** tab on the right phone, then **Start listening**.

> "For blind and low-vision fans: ball-by-ball commentary spoken in English or Hindi, never ahead of their screen, with captions for screen readers."

**2:20 · Close**
Press **Jump to final over** and let the match finish to show the summary card. If you're short on time, just say:

> "Same match, two very different nights. A normal chat spoiled these moments; SAME BALL spoiled none."

**Backup:** press **D** to open the Debug Drawer. It lists every real AI call (anchoring, recap, referee, DRS), with its model, speed and fact-guard result.

## Submission text

**SAME BALL: a spoiler-safe second screen for live cricket**

Live streams run anywhere from a few seconds to over a minute behind the ground, and every fan's delay is different, but group chats run on real time. The fan furthest behind gets spoiled by their own friends.

SAME BALL gives every fan their own timeline. AI reads each chat message, finds the ball it reacts to, and decides whether it would spoil it. The message is then released to each fan only when their screen shows that ball. Until then it waits in a "vault" that shows only a count.

- **Sync Chat:** a tap test measures your delay. Reactions, alerts and score updates arrive at your moment.
- **Ad Gap Recap:** when an ad replaces live balls, a short catch-up card lists what you missed, never anything beyond your screen.
- **Banter Referee:** stat claims in the chat get a TRUE / FALSE / MISLEADING / UNVERIFIABLE badge with the real number.
- **Stadium Mode:** for fans at the ground, with DRS explainers, "look here" field-change notes, and "why has play stopped?" cards.
- **Ears On:** spoken ball-by-ball in English and Hindi, with captions, for blind and low-vision fans.
- **Haptics:** distinct vibrations for runs, fours, sixes, wickets, reviews and the result.
- **Trustworthy AI:**
  - Structured output validated with Zod.
  - A fact guard that rejects any number, name or ball the AI writes that isn't in the data.
  - Data checks that override the model when it contradicts the facts.
  - A labelled rule-based fallback, so the app works even without AI.
  - On 239 hand-labelled chat messages, live Gemini caught 98.4% of spoilers (the rule-based fallback alone: 96.9%).

Built with Next.js, TypeScript, Gemini (Claude also supported), the Web Speech API and the Vibration API, with 118 unit tests and an end-to-end test against the live site. Concept prototype: the match, stats and chat are simulated demo data.
