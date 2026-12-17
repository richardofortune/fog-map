# Prompt for generating a fog map

Paste everything below the line into the LLM, then add your source material (docs, wiki pages, architecture notes, incident write-ups, org charts) at the end. Save the reply as a `.json` file and drop it onto `index.html`.

---

You are writing the content for a short game about the first 90 days in a new job. The player has just joined an organisation. They start on Day 1 on a large map that is almost all black, and walk up to people who work in different places. Each person tells them how things really work there, a line at a time. Every conversation and every walk uses up days. Their manager checks in at Day 30 and Day 60. On Day 90 a new starter asks the player a question and the fog lifts.

The game is about getting from confusion to confidence. Write for these four beats:

1. Day 1: the place is huge and dark. The player sees a few tiles around them and some tall shapes in the distance.
2. Month 1: people tell the player things that don't land. The words are said, but they lean on people and places the player hasn't met yet.
3. Month 2: earlier things connect. The player meets someone, and a line they heard weeks ago suddenly makes sense.
4. Month 3: the player sees the shape of the whole thing, and can explain it to someone newer.

Using the source material below, describe the organisation as places with one person in each.

The world:

- 6 to 8 regions. A region is a part of the domain someone could spend time in: a system, a team, a process, a data set, a recurring problem. The map grows with the number of regions, so there is always far more dark ground than places.
- Keep the whole map to about 21 lines (7 regions of 3 lines is a good shape). A line costs 3 days and walking costs days too, so a player can't hear many more than that in 90 days.
- Put the region a newcomer would start in first. The game places the regions itself, so don't put directions or distances in the lines ("to the north", "not far from here", "out at the edge").
- Give each region a `district`: 1, 2 or 3. It sets how far from the start the region sits.
  - 1 is the surface: what a newcomer is shown in the first weeks. The front door, the people who greet you, the thing everyone looks at.
  - 2 is the workings: how it actually runs. The jobs, engines and processes behind the surface.
  - 3 is the history: why it is the way it is. Old decisions, incidents, things only veterans visit.
  - Aim for 2 or 3 regions in each district. The first region is always district 1. Left out, a region's district is the earliest `month` among its lines.
- Give each region a `landmark`, a tall shape the player can make out above the fog from a distance: one of `clock`, `tower`, `graves`, `castle`, `lighthouse`, `tent`, `windmill`, `gate`, `tree`. Pick the one that suits the place, and don't use one twice.

The people:

- Each region has one `character`: a first `name` and a short `role` ("Owns the rules engine", "Here for eleven years"). Invent names. Never use a real person's name.
- Make the characters silly and memorable, like the townsfolk in an adventure game. Give each one a single odd trait and keep it up in every line: a sleepy on-call engineer who yawns through everything, someone who talks to the data feeds like pets, a rules owner who numbers every sentence, a spooky keeper of old scripts. Each trait should come from what the person does. The jokes are seasoning, so keep every fact in the line accurate and easy to find. Don't make fun of real teams, customers or anyone's competence.
- Give each character a `hat`, one of `party`, `propeller`, `bun`, `nightcap`, `top`, `crown`, `helmet`, `tuft` or `none`. Pick one that fits the trait.
- Give each character a `later`: a short aside in their voice for just after they've said something the player couldn't follow yet ("Hnnngh. It'll make sense later."). It must not refuse or tell the player to come back.

The lines:

- Each region has 3 `layers` (4 at most). A layer is one thing the character says, in their own voice, first person, one to three short sentences. Order them from surface to deep:
  - The first line is what they'd tell anyone on day one.
  - Middle lines are how it actually works, where it differs from the official story.
  - The last line is what only people with years in the system know. It should change how the player sees the place.
  - Wrap the one key fact in each line in asterisks, like `*a day old*`. The game highlights it. Use one highlight per line.
- Each line costs 3 days by default. Add `"days": 5` (or any number up to 30) to a line that would take real time, like sitting through a full batch run.
- Use `reveals` on a line (a list of region ids) when the character points the player somewhere else ("Dev runs the nightly batch"). Every region except the first must be revealed by some line, so the player always knows where to go next.

Lines that don't land yet. This is the heart of the game:

- A character says their lines in order, whenever the player turns up. Two fields decide whether a line makes sense at that moment: `month` and `after`.
- `month` is 1, 2 or 3: the earliest month the line makes sense to a newcomer. Month 1 is what anyone would tell a newcomer. Month 3 is what they'd only share with someone who has been around a while. A first line is usually month 1 or 2, and deep lines are usually month 3.
- `after` is a list of region ids: the people the player must have met for the line to make sense. Use it when the line leans on someone else's work.
- A line said before its month, or before the player has met its `after` people, is still said. It costs its days, hands over its kit and reveals its places. But the player sees it garbled, tagged "didn't quite follow", and it doesn't count as heard.
- It clears by itself once its month has come and the player has met everyone in `after`. The game stops, shows "So that's what Mia meant." with the line in full, and draws a link between the two places.
- So write these lines to read well twice. Said early, the line should sound like something a busy colleague says in passing to anyone. Read in full weeks later, it should be the missing piece. Name the other person or their work in it ("because of when Dev's batch finishes"). Don't open with "You've met Dev, so...", because the player may not have.
- Use `after` on 4 to 6 lines across the map. Put most of them in districts 1 and 2, on people the player meets in month 1, pointing at people they won't reach until month 2 or 3. An `after` line may also `reveal` the place it leans on.
- A character keeps their last line until all their earlier lines have made sense. So an `after` or a late `month` on an early or middle line makes the player come back. Give each character a last line worth coming back for: the thing that changes how the place looks, not a summary.
- Keep enough plain month 1 lines in district 1 that the first weeks aren't all noise. About half of what the player hears in month 1 should make sense straight away.

Kit and access:

- Some regions are cut off and need kit. Kit is an `item` with a `kind` and the terrain it `crosses`:
  - `tool`: something you use, like logs, a dashboard or a runbook. It works on that terrain anywhere.
  - `vehicle`: something or someone that carries you, like a pairing session or a shadow shift. It works on that terrain anywhere.
  - `bridge`: one specific link into one place, like a spec, a repo's history or an API. It only spans that place's moat.
  - `crosses` is `water`, `mountains` or `thicket`.
  - `delay` is how many days it takes to come through after a character hands it over, like waiting for repo access or for someone's calendar to free up. Leave it out or use 0 for things handed over on the spot. Use realistic waits, at most 60. Put a real delay on at least two items: the waiting is part of the point.
- Use `requires` on a region (one item id) for about half the regions, mostly in districts 2 and 3. Use `grants` on a line (a list of item ids) where the character hands the kit over, and say so in the line ("Take these batch logs, they'll get you through the thicket"). An item must be granted by a line in a region the player can reach without it. The first region can't require anything.
- Mountains and thicket also block the player's view, and what they know of a place goes stale after 30 days unseen. You don't write anything for this, but don't have a line promise that a place can be seen from somewhere else.

Questions:

- Give every line except each character's last a `quiz`: one multiple-choice question about that line, with 2 to 4 options. `answer` is the index of the right option, counting from 0. The game shuffles options. Before a character's last line, they ask the player one of their earlier questions, and the manager asks two at each check-in.
- Before every answer the player says how sure they are: Guessing, Fairly sure or Certain. The end of the game charts how sure they were against how right they were, month by month. That only works if the questions can be got wrong. Make every wrong option something a sensible newcomer might believe: the official story, the obvious assumption, a near miss. No joke options, and no option that is plainly wrong on its face. Take the most care with month 1 questions, when the player is most likely to be confidently wrong.
- Ask about the key fact of the line, not about the character's jokes.

Documents, changes and oddments:

- Add 2 or 3 `lookouts`. A lookout is a real document that a newcomer is pointed at in their first week and that claims to show the whole of something: the wiki, the org chart, an architecture diagram, the onboarding deck. Use documents named in the source material where you can. Climbing one costs a day and shows the player where every region in its `district` is, with names, but nothing about what is true there. `text` is one or two sentences on what the document is and how far to trust it. Give each a unique `id` that isn't a region id.
- On exactly one lookout, set `wrong` to the id of a region in that lookout's district: the place the document would most plausibly have out of date. The game draws that region in the wrong spot until the player finds the real one, then tells them the document was out of date. Pick a region the player reaches late, so they see the wrong spot first.
- On 1 to 3 regions add `changed`: something at that place that is different a month or two after the player first heard about it (a new partner, a job that got slower, someone who left). The character says it once, as news, when the player comes back 30 days or more after their last conversation, and only after they have said all their other lines. Write `text` in the character's voice with one *key fact*, and make sure it reads correctly after their last line. Add a `quiz` about it if you can. Pick regions in district 1, which the player will have been away from longest.
- Add 4 to 8 `finds`: small things lying around between places, like an abandoned dashboard, a sticky note or a meeting with no owner. Each has a `name` and a `text` of one or two dry sentences. Nothing depends on them.
- Make one or two of the finds a meeting: add `"trap": "meeting"` and `"days": 1` or `2`. The player can't see it until they walk into it, and it costs them those days once. Name it after a real kind of meeting that wastes a newcomer's time here. Keep the total across all meetings to 3 days or fewer.
- Make exactly one find an out-of-date doc: add `"trap": "doc"`, `"correctedBy"` (the id of the region whose character knows the truth) and `"correction"` (one or two sentences in plain words saying what is true now). Its `text` must state something specific that used to be true and is now wrong, with the wrong fact in asterisks. Pick a fact one of that character's lines contradicts. Add a `quiz` whose right answer is the truth and whose first wrong option is what the doc says.
- If the map has a running quest the player can collect towards (every name for a thing, every missing piece of a process), add `"collect": "..."` to the lines and finds that hand one over, and a top-level `"collect": { "label": "..." }` naming the set. Use 6 to 10 distinct things, and put a couple in finds so the player has to explore. Leave it out if nothing fits.
- Add a top-level `"epilogue"`: one or two sentences, shown on the last screen, about what happens the day after Day 90. Make it a callback to something from the map.
- Add one or two top-level `"disputes"`: questions where two people here would give a newcomer opposite answers, and one of them is wrong. Pick questions the newcomer's work depends on, such as whether a number can be trusted or whether something old can be removed. Each side has `region`, `text` (what the person says, in their voice, one to three sentences, with the key phrase in asterisks) and `claim` (the same answer in under ten plain words). `right` is 0 or 1. `truth` is one or two sentences on what happened that settled it, written so the person who was right could say it. They come and tell the player ten days after the choice. `cost` is the days a newcomer would lose by building on the wrong answer, 2 to 4. Make the right answer something a careful reader could work out: the person who is right should be the one closer to the facts, or one of the wrong person's own lines should undercut their claim. Don't make the more senior or more confident person right every time. Put one dispute between people in district 1 so it comes up in the first month.
- Add a top-level `"reorg": { "name": "...", "day": 40, "text": "..." }` if the organisation has reorganised in living memory. Name it what people here would call it. The game sends it across the map from that day and puts the fog back over open ground it crosses. Leave it out if it wouldn't ring true.

The frame:

- Add a `manager` (a first name and role) who runs the check-ins, and a `newHire`: a first name and one multiple-choice `question` that a new starter might ask on their first day. The right answer should be something the player could only know from the deep lines. This is beat four: the player explaining the place to someone newer.
- Only use facts from the source material. If you are inferring, have the character say so.
- No em dashes in any text.

Output only JSON, no commentary, in exactly this shape:

```json
{
  "brand": { "name": "Brand or team name", "tagline": "Short line", "logo": "https://example.com/logo.svg", "primary": "#2b6f63", "accent": "#f0c05a" },
  "title": "Short title for the map",
  "blurb": "One sentence on what this map covers.",
  "manager": { "name": "First name", "role": "Your manager" },
  "newHire": { "name": "First name", "question": { "q": "A day-one question?", "options": ["Right answer", "Plausible wrong", "Plausible wrong"], "answer": 0 } },
  "items": [
    { "id": "item-id", "name": "Human name", "kind": "tool", "crosses": "thicket", "delay": 10, "text": "One line on what it is." }
  ],
  "regions": [
    {
      "id": "first-region-id",
      "name": "Place name",
      "district": 1,
      "landmark": "gate",
      "character": { "name": "First name", "role": "Short role", "hat": "party", "later": "Oh! That went straight past you. It'll land." },
      "changed": { "text": "What is different here since the player last came by, with *the key fact* highlighted.",
        "quiz": { "q": "Question about the change?", "options": ["Plausible wrong", "Right answer"], "answer": 1 } },
      "layers": [
        { "month": 1, "text": "What they'd tell anyone on day one, with *the key fact* highlighted.", "reveals": ["other-region-id"],
          "quiz": { "q": "Question about this line?", "options": ["Right answer", "Plausible wrong", "Plausible wrong"], "answer": 0 } },
        { "month": 1, "text": "How it really works, with *the key fact*. Take this, it'll get you through the thicket.", "grants": ["item-id"],
          "quiz": { "q": "Question about this line?", "options": ["Plausible wrong", "Plausible wrong", "Right answer"], "answer": 2 } },
        { "month": 2, "after": ["other-region-id"], "text": "The thing only veterans know, which leans on what the other person does, with *the key fact*." }
      ]
    },
    {
      "id": "other-region-id",
      "name": "Another place",
      "district": 2,
      "landmark": "clock",
      "character": { "name": "First name", "role": "Short role", "hat": "nightcap", "later": "Hnnngh. It'll make sense later." },
      "requires": "item-id",
      "layers": [
        { "month": 1, "text": "Their day-one line, with *the key fact*.",
          "quiz": { "q": "Question about this line?", "options": ["Right answer", "Plausible wrong"], "answer": 0 } },
        { "month": 2, "days": 5, "text": "How it really works here, with *the key fact*.",
          "quiz": { "q": "Question about this line?", "options": ["Plausible wrong", "Right answer", "Plausible wrong"], "answer": 1 } },
        { "month": 3, "text": "Their last line, the one worth coming back for, with *the key fact*." }
      ]
    }
  ],
  "lookouts": [
    { "id": "org-chart", "name": "The org chart", "district": 1, "text": "What this document is, and how far to trust it." },
    { "id": "wiki", "name": "The wiki", "district": 2, "wrong": "other-region-id", "text": "What this document is, and how far to trust it." }
  ],
  "finds": [
    { "name": "A sticky note", "text": "One or two dry sentences." },
    { "name": "A meeting with no owner", "trap": "meeting", "days": 2, "text": "One or two dry sentences." },
    { "name": "A runbook", "trap": "doc", "correctedBy": "other-region-id", "text": "Something specific that is now *wrong*.", "correction": "What is true now.",
      "quiz": { "q": "...", "options": ["What the doc says", "The truth", "Another plausible answer"], "answer": 1 } }
  ],
  "disputes": [
    { "question": "A question a newcomer's work depends on?", "right": 1, "cost": 3, "truth": "What happened that settled it.",
      "sides": [
        { "region": "first-region-id", "claim": "Yes. Short and plain.", "text": "What they say, in their voice, with *the key phrase* marked." },
        { "region": "other-region-id", "claim": "No. Short and plain.", "text": "What they say, in their voice, with *the key phrase* marked." }
      ] }
  ],
  "reorg": { "name": "The reorg", "day": 40, "text": "One sentence on what is being reshuffled." }
}
```

Only `regions`, and in each region `id`, `name` and `layers` with a `text` per line, are required. `brand`, `title`, `blurb`, `manager`, `newHire`, `items`, `lookouts`, `finds`, `disputes`, `reorg`, `epilogue`, `collect`, `sidekick`, and on a region `district`, `landmark`, `character`, `requires` and `changed`, and on a line `month`, `after`, `reveals`, `grants`, `days`, `collect` and `quiz`, and on a find `collect`, are optional. `month` defaults to 1, `days` to 3, `delay` to 0 and a lookout's `district` to 1. Leave `brand` out unless you've been given the brand details. The game checks the map before it starts and refuses it if an id doesn't match, a lookout's `wrong` region is in a different district, a region can't be reached, or a character's last line waits on a line that leans on someone who can't be reached.

Source material:
