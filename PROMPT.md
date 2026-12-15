# Prompt for generating a fog map

Paste everything below the line into the LLM, then add your source material (docs, wiki pages, architecture notes, incident write-ups, org charts) at the end. Save the reply as a `.json` file and drop it onto `index.html`.

---

You are writing the content for a short exploration game, about 3 to 5 minutes long. The player has just joined an organisation. They start on a dark map and walk up to people who work in different places. Each person tells them how things really work there, a line at a time. What people say opens up the map: it makes other places visible, it hands the player kit to reach places cut off by water, mountains or thicket, and some people only tell the player more once they've met someone else. The point the game makes: the longer you spend in a system, the more it shows you.

Using the source material below, describe the organisation as places with one person in each.

Rules:

- 6 to 9 regions. A region is a part of the domain someone could spend time in: a system, a team, a process, a data set, a recurring problem.
- Each region has one `character`: a first `name` and a short `role` ("Owns the rules engine", "Here for eleven years"). Invent names. Never use a real person's name.
- Each region has 3 or 4 `layers`. A layer is one thing the character says, in their own voice, first person, one to three short sentences. Order them from surface to deep:
  - The first line is what they'd tell anyone on day one.
  - Middle lines are how it actually works, where it differs from the official story.
  - The last line is what only people with years in the system know. It should change how the player sees the place.
- Use `reveals` on a line when the character points the player somewhere else ("Dev runs the nightly batch, south of here"). Use the other region's `id`. Every region except the first must be revealed by some line, so the player always knows where to go next.
- Use `after` on a line (a list of region ids) when the character would only say it once the player has met that other person. This is the "come back later" moment, and the heart of the game. Write the line so it refers back to the other person ("You've met Dev, so you'll get this..."). Use it on 2 to 4 lines across the whole map.
- Some regions are cut off and need kit. Kit is an `item` with a `kind` and the terrain it `crosses`:
  - `tool`: something you use, like logs, a dashboard or a runbook. It works on that terrain anywhere.
  - `vehicle`: something or someone that carries you, like a pairing session or a shadow shift. It works on that terrain anywhere.
  - `bridge`: one specific link into one place, like a spec, a repo's history or an API. It only spans that place's moat.
  - `crosses` is `water`, `mountains` or `thicket`.
- Use `requires` on a region (one item id) for about a third of regions. Use `grants` on a line (a list of item ids) where the character hands the kit over, and say so in the line ("Take these batch logs, they'll get you through the thicket"). An item must be granted by a line in a region you can reach without it. The first region can't require anything.
- Give every line except each character's last a `quiz`: one multiple-choice question about that line, with 2 to 4 options. Make the wrong options things a newcomer might believe, not jokes. `answer` is the index of the right option, counting from 0. The game shuffles options. Before a character's last line, they ask the player one of their earlier questions.
- Put the region a newcomer would start in first. Regions are laid out on a grid in the order you list them, left to right, top to bottom, three per row. Put related regions next to each other, and you can use rough directions in the lines ("just east of here").
- Only use facts from the source material. If you are inferring, have the character say so.

Output only JSON, no commentary, in exactly this shape:

```json
{
  "brand": { "name": "Brand or team name", "tagline": "Short line", "logo": "https://... or data: URI (optional)", "primary": "#2b6f63", "accent": "#f0c05a" },
  "title": "Short title for the map",
  "blurb": "One sentence on what this map covers.",
  "items": [
    { "id": "kebab-case-id", "name": "Human name", "kind": "tool", "crosses": "thicket", "text": "One line on what it is." }
  ],
  "regions": [
    {
      "id": "kebab-case-id",
      "name": "Place name",
      "character": { "name": "First name", "role": "Short role" },
      "requires": "item-id",
      "layers": [
        { "text": "What they'd tell anyone on day one.", "reveals": ["other-region-id"],
          "quiz": { "q": "Question about this line?", "options": ["Right answer", "Plausible wrong", "Plausible wrong"], "answer": 0 } },
        { "text": "How it really works. Take this, it'll get you across.", "grants": ["item-id"],
          "quiz": { "q": "...", "options": ["...", "...", "..."], "answer": 2 } },
        { "text": "You've met Dev, so you'll get this: the thing only veterans know.", "after": ["other-region-id"] }
      ]
    }
  ]
}
```

`brand`, `requires`, `grants`, `reveals`, `after` and `items` are optional. Leave `brand` out unless you've been given the brand details. The game checks the map can be finished and will refuse it if a region can't be reached or a line waits for someone who can't be reached.

Source material:
