# Prompt for generating a fog map

Paste everything below the line into the LLM, then add your source material (docs, wiki pages, architecture notes, incident write-ups, org charts) at the end. Save the reply as a `.json` file and drop it onto `index.html`.

---

You are writing the content for a short game about the first 90 days in a new job. The player has just joined an organisation. They start on a dark map on Day 1 and walk up to people who work in different places. Each person tells them how things really work there, a line at a time. Every conversation and every walk uses up days. What people say opens up the map: it makes other places visible, it gets the player access to places cut off by water, mountains or thicket (access often takes days or weeks to come through), and some people only tell the player more in a later month, or once they've met someone else. Their manager checks in at Day 30 and Day 60. On Day 90 a new starter asks the player a question. The point the game makes: the first 90 days are fog, and it lifts as you spend time in the system.

Using the source material below, describe the organisation as places with one person in each.

Rules:

- 6 to 9 regions. A region is a part of the domain someone could spend time in: a system, a team, a process, a data set, a recurring problem.
- Each region has one `character`: a first `name` and a short `role` ("Owns the rules engine", "Here for eleven years"). Invent names. Never use a real person's name.
- Make the characters silly and memorable, like the townsfolk in an adventure game. Give each one a single odd trait and keep it up in every line: a sleepy on-call engineer who yawns through everything, someone who talks to the data feeds like pets, a rules owner who numbers every sentence, a spooky keeper of old scripts. Each trait should come from what the person does. The jokes are seasoning, so keep every fact in the line accurate and easy to find. Don't make fun of real teams, customers or anyone's competence.
- Give each character a `hat`, one of `party`, `propeller`, `bun`, `nightcap`, `top`, `crown`, `helmet`, `tuft` or `none`. Pick one that fits the trait.
- Give each character a `later`: a short line in their voice for when they won't say more yet ("Hnnngh. Five more minutes."). The game adds who to meet or which month to come back.
- Each region has 3 or 4 `layers`. A layer is one thing the character says, in their own voice, first person, one to three short sentences. Order them from surface to deep:
  - The first line is what they'd tell anyone on day one.
  - Middle lines are how it actually works, where it differs from the official story.
  - The last line is what only people with years in the system know. It should change how the player sees the place.
  - Wrap the one key fact in each line in asterisks, like `*a day old*`. The game highlights it. Use one highlight per line.
- Give every line a `month`: 1, 2 or 3. It's the earliest month the character would say it. Month 1 is what anyone would tell a newcomer. Month 3 is what they'd only share with someone who has been around a while. A character's first line is usually month 1 or 2, and the deep lines are usually month 3. Regions the player can't reach until they have access can start at month 2. Keep some month 1 lines spread across the regions near the start, so the first weeks aren't empty.
- Each line costs 3 days by default. Add `"days": 5` (or any number up to 30) to a line that would take real time, like sitting through a full batch run.
- Use `reveals` on a line when the character points the player somewhere else ("Dev runs the nightly batch, south of here"). Use the other region's `id`. Every region except the first must be revealed by some line, so the player always knows where to go next.
- Use `after` on a line (a list of region ids) when the character would only say it once the player has met that other person. This is the "come back later" moment, and the heart of the game. Write the line so it refers back to the other person ("You've met Dev, so you'll get this..."). Use it on 2 to 4 lines across the whole map.
- Some regions are cut off and need kit. Kit is an `item` with a `kind` and the terrain it `crosses`:
  - `tool`: something you use, like logs, a dashboard or a runbook. It works on that terrain anywhere.
  - `vehicle`: something or someone that carries you, like a pairing session or a shadow shift. It works on that terrain anywhere.
  - `bridge`: one specific link into one place, like a spec, a repo's history or an API. It only spans that place's moat.
  - `crosses` is `water`, `mountains` or `thicket`.
  - `delay` is how many days it takes to come through after a character hands it over, like waiting for repo access or for someone's calendar to free up. Leave it out or use 0 for things handed over on the spot. Use realistic waits, at most 60. Put a real delay on at least two items: the waiting is part of the point.
- Use `requires` on a region (one item id) for about a third of regions. Use `grants` on a line (a list of item ids) where the character hands the kit over, and say so in the line ("Take these batch logs, they'll get you through the thicket"). An item must be granted by a line in a region you can reach without it. The first region can't require anything.
- Give every line except each character's last a `quiz`: one multiple-choice question about that line, with 2 to 4 options. Make the wrong options things a newcomer might believe, not jokes. `answer` is the index of the right option, counting from 0. The game shuffles options. Before a character's last line, they ask the player one of their earlier questions.
- Add a `manager` (a first name and role) who runs the check-ins, and a `newHire`: a first name and one multiple-choice `question` that a new starter might ask on their first day. The right answer should be something the player could only know from the deep lines.
- Put the region a newcomer would start in first. Regions are laid out on a grid in the order you list them, left to right, top to bottom, three per row. Put related regions next to each other, and you can use rough directions in the lines ("just east of here").
- Only use facts from the source material. If you are inferring, have the character say so.

Output only JSON, no commentary, in exactly this shape:

```json
{
  "brand": { "name": "Brand or team name", "tagline": "Short line", "logo": "https://... or data: URI (optional)", "primary": "#2b6f63", "accent": "#f0c05a" },
  "title": "Short title for the map",
  "blurb": "One sentence on what this map covers.",
  "manager": { "name": "First name", "role": "Your manager" },
  "newHire": { "name": "First name", "question": { "q": "A day-one question?", "options": ["Right answer", "Plausible wrong", "Plausible wrong"], "answer": 0 } },
  "items": [
    { "id": "kebab-case-id", "name": "Human name", "kind": "tool", "crosses": "thicket", "delay": 10, "text": "One line on what it is." }
  ],
  "regions": [
    {
      "id": "kebab-case-id",
      "name": "Place name",
      "character": { "name": "First name", "role": "Short role", "hat": "nightcap", "later": "Hnnngh. Five more minutes." },
      "requires": "item-id",
      "layers": [
        { "month": 1, "text": "What they'd tell anyone on day one, with *the key fact* highlighted.", "reveals": ["other-region-id"],
          "quiz": { "q": "Question about this line?", "options": ["Right answer", "Plausible wrong", "Plausible wrong"], "answer": 0 } },
        { "month": 2, "text": "How it really works. Take this, it'll get you across.", "grants": ["item-id"],
          "quiz": { "q": "...", "options": ["...", "...", "..."], "answer": 2 } },
        { "month": 3, "text": "You've met Dev, so you'll get this: the thing only veterans know.", "after": ["other-region-id"] }
      ]
    }
  ]
}
```

`brand`, `hat`, `later`, `manager`, `newHire`, `requires`, `grants`, `reveals`, `after`, `days`, `delay` and `items` are optional. `month` defaults to 1. Leave `brand` out unless you've been given the brand details. The game checks the map can be finished and will refuse it if a region can't be reached or a line waits for someone who can't be reached.

Source material:
