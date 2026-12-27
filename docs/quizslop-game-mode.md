# QuizSlop: Adaptive Party Trivia

How QuizSlop works today, and the content rules for its catalog. The code is
authoritative for exact numbers: `src/games/quizslop/game-constants.ts` has the
timers and points.

> **Bring your niche. Bet on your friends' misses. See who can keep up.**

2-8 human players bring a topic they claim to know, answer multiple-choice
questions in private, and bet on which friend will miss. Each player's questions
quietly adapt to how they are doing. QuizSlop has no AI players and makes no
model calls: every question comes from a human-reviewed catalog. Players talk in
person or on their own call; the app adds no chat or voice capture.

## Words on screen

Screens say **"bet"**. Internal names keep "call" (the `CALL` phase,
`quizSlopCalls`, `callTokens`). Screens don't use "call", "token", "tier", "Home
Turf" or "House Choice" as terms; the "Called It" award is the exception. A Home
Turf round is "{Name}'s topic", and the House Choice is "the last topic".

## Topics and the deck

**In the lobby,** each phone is dealt six topics, with a Shuffle for more. A
topic belongs to the first player who picks it. A player who picks nothing gets a
random one at the start. The lobby leaves out topics from the room's previous
game while enough others remain.

**At the start** the server freezes the deck:

1. One **warm-up** from the catalog.
2. One **Home Turf** round per player, on their topic. The order avoids putting
   two topics of the same category next to each other where it can.
3. One **House Choice**, voted on by the room from three topics, from three
   categories where possible. It is worth double.

A game therefore has two more rounds than it has players.

## Hidden Adaptive Difficulty

Every topic has one question per internal tier:

| Tier     | Calibration target                                               |
| -------- | ---------------------------------------------------------------- |
| `EASY`   | Foundational, iconic, or directly inferable by a newcomer        |
| `MEDIUM` | Familiar but not automatic for a casual fan                      |
| `HARD`   | Requires real subject knowledge or committed enthusiasm          |
| `INSANE` | Specialist knowledge that remains fair, sourced, and unambiguous |

Harder questions need more knowledge. They never rely on trick wording,
pointless obscurity or difficult syntax.

- Everyone starts each game at `EASY`. A right answer moves a player up one tier
  and a miss or timeout moves them down one, clamped at both ends.
- Each player has one ladder for the whole game, whatever the topic.
- Players on the same tier in a round get the same question and choice order.
- Tiers never reach a client. Points are the same at every tier.
- When a rematch would repeat a question, the player gets the nearest tier the
  room hasn't seen instead.

Flat points across personalized tiers are a deliberate party-game tradeoff. The
winner did best against the challenge they were served, so the product must not
claim everyone answered equally hard questions.

## Standard Round

### 1. Bets (`CALL`)

The TV shows the round's topic while phones bet.

- Each player has two bets per game, and can place one per round on another
  player to miss. Several players can bet on the same target.
- A bet can be undone until betting closes, and is secret until then.
- If the target misses or runs out of time, the bettor gains 150. If the target
  is right, the bettor loses 150. The target's score never changes. A bet on
  someone who had no question is refunded.
- The phase is skipped when no connected player has a bet left.

### 2. Answer (`ANSWER`)

Each phone shows its player's question and four choices. One tap locks the
answer, and it can't be changed. The phone ignores taps for the first 0.4 s so a
tap meant for the previous screen doesn't count. The TV shows the open bets and
who has locked in.

A right answer is worth 100, or 200 in the last round. A miss or no answer is
worth 0.

### 3. Reveal (`REVEAL`)

Players who shared a question are revealed together, one group per step, so a
round has one to four steps. The topic owner's group goes last. Each step shows
the question, who picked what, the right answer, the explanation and the bets it
settles. Players can react once per emoji per step.

Points, refunds and tier moves are applied once, when the round's reveals end.

### 4. Results (`ROUND_RESULTS`)

The scoreboard. The last round skips it and goes straight to the final screen.

### The last round (`HOUSE_VOTE`)

The last round opens with the vote for its topic. Each player votes once and
can't change it. The most votes win; ties, or no votes, are settled by the
slate's order. The round then runs like any other, for double points.

### Winner and awards

The highest score wins. Ties go to the most points from questions, then the most
bets won, and then the players share the win. Awards, each skipped when its count
is zero and shared on a tie:

- **Called It:** most bets won.
- **False Alarm Department:** most bets lost.
- **Suspiciously Well-Read:** most right answers.

"Play again" keeps the room and its players, resets scores, and avoids the
previous game's topics and questions where the catalog allows.

## Timers, Advancement, and Disconnects

| Phase           | Seconds            | Ends early when every connected player has         |
| --------------- | ------------------ | -------------------------------------------------- |
| `CALL`          | 30                 | bet, passed, or has no bets left                   |
| `ANSWER`        | 30                 | locked an answer                                   |
| `REVEAL`        | 15 per question    | never                                              |
| `ROUND_RESULTS` | 12                 | never                                              |
| `HOUSE_VOTE`    | 30                 | voted                                              |

- At the deadline, an undecided bettor passes and an unlocked answer is a miss.
- The host can advance any phase. With timers off, no phase has a deadline.
- A disconnected player doesn't hold up the room. If they haven't
  answered by the end of `ANSWER`, it counts as a miss.
- The game ends after a round's results if fewer than two active players remain.
  If the host ends it during a reveal, that round still counts.
- Deadlines, host controls, host failover and rejoining work as in every other
  mode. See [Architecture](architecture.md).

## What each client may see

`convex/quizslop/view.ts` decides what is sent:

- Nobody receives tiers, sources, canonical facts or neutral questions.
- During `ANSWER`, a player receives only their own question. Correct answers are
  sent only for questions already revealed.
- Bets are hidden from others while betting is open, so another player's count
  of bets left doesn't drop until it closes.
- Votes are hidden until the vote closes.

## Question Content Contract

Types are in `src/games/quizslop/types.ts`, and the limits are enforced by
`content-validation.ts`. Each question has:

- `neutralQuestion`: the plain question, used to check the facts. No negative
  phrasing such as "which is not".
- `displayPrompt`: the funny version players see.
- `choices`: four parallel options, never "all of the above" or "none of the
  above". The catalog stores the right one first; each game shows them in a
  stable shuffled order (`shuffle.ts`), and views and scoring use that order.
- `canonicalFact`: the fact being tested.
- `explanation`: the fact first, then at most one short joke.
- `comedyDevices`: one or two tags, the main device first.
- `sources`: one to three public pages, exactly one marked primary, each with a
  short supporting excerpt, a retrieval time and a content hash.

A pack has one question per tier and at least three different primary comedy
devices. `catalog.test.ts` also keeps text short enough to fit the TV.

### Reviewed topic catalog

The catalog lives in `src/games/quizslop/config/`. The catalog checks
require at least 25 active topics across at least six categories besides `OTHER`.

- A topic can be played only with separate factual and comedy approval, a named
  reviewer, and a comedy rating of `WITTY` or `BIG_LAUGH`.
- An AI agent may draft, source and validate content. **Only a human may approve
  it.**
- Question and topic IDs are stable and never reused. Raise `packVersion` when a
  topic's content changes.
- Games read questions from the deployed catalog, so an edit affects games in
  progress.
- Canonical keys and source hashes are recomputed, and a mismatch fails.

```sh
vp run quizslop:catalog:validate           # structure
vp run quizslop:catalog:validate-approved  # also fails on unapproved content
vp run quizslop:catalog:review             # writes a review document
```

## Comedy and Voice Contract

Priorities, in order:

1. The fact is correct and supported by its source.
2. The question and every choice are unambiguous.
3. The wording is as funny as those allow.

A funnier line never rescues a weak fact, leaks the answer or makes a question
harder to parse. Use the specificity and read-aloud checks in the
[Prompt Design Guide](prompt-design-guide.md), but not its blanks, current events
or shock advice.

| Part             | Example                                                                                            |
| ---------------- | -------------------------------------------------------------------------------------------------- |
| Neutral question | Which planet has the shortest day?                                                                 |
| Display prompt   | Which planet spins like it just remembered the oven is on, finishing a day in roughly ten hours?   |
| Correct answer   | Jupiter                                                                                            |
| Explanation      | Jupiter rotates once in just under ten hours. The largest planet is apparently late for something. |

### Voice rules

- Prefer one unexpected concrete detail over a pile of quirky adjectives.
- Keep it short enough to read aloud in a noisy room.
- Comedy never adds an input, phase or scoring rule.
- Vary the comedy across a pack. Don't reuse a joke template.
- Keep all four choices alike in form, length and joke density. One gag choice
  beside three plausible ones gives away information.
- Joke about the topic, never about a player's intelligence, identity, body or
  unfamiliarity with it.
- Favour evergreen humour over memes, scandals and slang.
- Avoid generic AI comedy: "chaos", "unhinged", "plot twist", "because of
  course", therapy-speak and self-aware robot jokes.
- Stay party-safe. No cruelty, sexual content or hate.

### Rejected voice

More examples of questions that must not ship, by reason, are in
`config/difficulty-examples.ts`.

| Rating        | Rejected example                                                          | Why it fails                                                    |
| ------------- | ------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `FLAT`        | Which cheese is traditionally used in tiramisu?                           | Correct, but it has no authored voice.                          |
| `TRY_HARD`    | Which unhinged chaos-cheese goblin yeets itself into tiramisu?            | Generic internet slang piles up without a specific observation. |
| `ANSWER_LEAK` | Which creamy Italian cheese beginning with "mascar-" belongs in tiramisu? | The joke-shaped clue gives away the key.                        |
| `MEAN`        | Only an idiot misses this: which cheese goes in tiramisu?                 | It targets the player instead of the subject.                   |

## Accessibility

- Never show correctness, votes, bets or topic ownership by colour alone.
- Keep the question and all four choices readable on narrow phones and at browser
  zoom.
- Honour reduced motion.
- Every sound cue has a visible equivalent.
- The game is English only.

## Where the code lives

| Path                         | Role                                                  |
| ---------------------------- | ----------------------------------------------------- |
| `convex/quizslop/mode.ts`    | Phases, scoring and settling on the shared engine     |
| `convex/quizslop/play.ts`    | Player mutations                                      |
| `convex/quizslop/view.ts`    | Public and private views                              |
| `convex/quizslop/tables.ts`  | Seats, rounds, answers, bets, reactions, house votes  |
| `src/games/quizslop/`        | Pure rules, content checks, the catalog and the UI    |
| `scripts/quizslop/`          | Catalog validation and review                         |
| `src/dev/fixtures/quizslop.ts` | `/dev/ui` fixtures                                  |

## Cut, possibly later

None of this exists in the code. The earlier designs are in this file's Git
history.

- **AI-written packs and custom topics,** with source retrieval and independent
  checking before a game. Any return must keep the rule that model memory alone
  never decides a scored fact.
- **Disputes,** where the room could challenge a question. Every ruling is final
  today.
