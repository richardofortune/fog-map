# Fog map

A short fog-of-war game about your first 90 days in a new job. You start on Day 1 on a big map that is almost all black, and walk up to the people who work in each place. Everything you do uses up days.

The game follows how a new job goes:

1. Day 1. The place is huge and you can see almost none of it.
2. Month 1. People tell you things that don't land yet. You see them garbled.
3. Month 2. You meet more people, and things you were told weeks ago start to make sense.
4. Month 3. You can see the shape of the place. On Day 90 a new starter asks you a question, and the fog lifts.

The game is a scaffold. The places, people and lines come from a JSON file, which you generate by giving an LLM [PROMPT.md](PROMPT.md) and your own source material (docs, architecture notes, incident write-ups). The frame around the board takes its name, logo and colours from the same file, so you can brand it for your team.

## Play it

Open `index.html` in a browser, or play it at <https://richardofortune.github.io/fog-map/>. It starts with a generic sample map.

- People are silly on purpose: each one has a hat, a habit and a voice. The Sound button turns the voice blips off.
- Click the ground or a person to walk there. Arrow keys or WASD also work. The route goes around obstacles.
- Walking up to someone with a "!" over their head starts a conversation. Space, Enter or a click moves it on. Space next to anyone talks to them again.
- Questions have two steps. First say how sure you are, then pick an answer. Click, or use the number keys for both.
- Walk up to a lookout tower and press Space, or click it, to climb it.
- The Goal box and the ring on the map tell you where to go next.
- The minimap in the corner shows the whole world. Black is ground you haven't seen. Click a spot you've seen or been told about to walk there.
- The Notebook keeps everything you've been told, including the lines you couldn't follow. It is its own screen: press N or the Notebook button, and Esc to go back. The game stops while it's open. On the left it shows the people you know about, placed where they are on the map, with a line between each pair you've connected. Click a person to read what connects them.
- "Get on with the job" skips a week. Use it when you're waiting for access or for something to make sense.
- Peek shows the whole map. It's there for checking your own content.
- Load your own map with the "Load map JSON" button, or drag a `.json` file onto the page. If you host the files, `index.html?src=path/to/map.json` loads a map from a URL.

## How it plays

### Days

- Each line someone tells you takes 3 days. Every 24 tiles you walk takes a day. The first climb of a lookout takes a day. The day counter is at the top right of the map.
- On Day 30 and Day 60 your manager checks in. The map shows what you've seen against the whole map, and the links you've found between places. They say how many things you've been told that don't make sense yet, and ask two questions about the ones that do.
- On Day 90 the new starter asks their question, the fog lifts off the whole map, and the links you didn't find show as dotted lines.

### The fog

- The world is much bigger than the screen. Ground you haven't seen is black. Ground you've seen but can't see right now is dimmed.
- How far you can see grows over the 90 days, from 4 tiles to 8. Mountains and thicket block your view of what is behind them. Water doesn't. Standing on a hill you see 3 tiles further, and over thicket. A place's own moat never hides the place.
- Places sit in three districts, further and further from where you start: the surface, the workings and the history.
- Every place has a tall landmark. You can make it out above the fog as a dark shape from two and a half times as far as you can see the ground, and in colour once you've seen the place.
- When someone mentions another place, that place lights up dimly on the map, with its person visible.
- A lookout is a document you've been pointed at, like the wiki or the org chart, drawn as a tower. Climbing it shows the outline and name of every place in its district, on the map and the minimap, without lifting the fog over them. One lookout can be out of date: it shows a place in the wrong spot until you find the real one.
- The game remembers the last day you saw each place. After 30 days unseen, the place loses its colour, and its label on the map, the minimap and in the Notebook reads "as of Day 12" until you see it again. A check-in names the places that have gone stale.
- Small finds lie between places. Walk onto one and its text shows at the top of the map for a few seconds. It also goes in the Notebook under "Found along the way". Finds cost no days.
- Some finds are traps. A meeting can't be seen until you walk into it. It costs a day or two, once, and is marked on the map afterwards. An out-of-date doc looks like any other find and goes in the Notebook as if it were true. Talk to the person who knows and it gets struck out and corrected. If you'd already met them, it doesn't fool you. A doc can carry a question, which your manager may ask at a check-in.
- Sometimes two people tell you different things about the same question. Each says their side straight after one of their ordinary lines. Once you've heard both, the game stops and asks who you'll work from: one, the other, or neither yet. Ten days later the person who was right comes and tells you what happened. If you chose right you lose nothing. If you held off you lose a day. If you chose wrong you lose the days it takes to redo the work. Both sides, your choice and how it came out go in the Notebook under "Two stories".
- If the map has a reorg, it starts on its day and crosses the map over a few weeks. The fog comes back over open ground it passes. The places and people stay where they were.

### Things that don't land yet

- Each line belongs to month 1, 2 or 3, and some lean on someone else (`after`). People say their lines in order when you turn up, whether or not you can follow them yet.
- A line said too early shows garbled, with a "didn't quite follow" tag, in the conversation and the Notebook. It still costs its days, lights up places and hands over kit. It doesn't count as heard, and nobody quizzes you on it.
- An unclear line clears by itself once its month has come and you've met the people it leans on. The game stops for a moment, shows "So that's what Mia meant." with the line in full, and draws the link between the two places. The Notebook marks the day it made sense.
- A character keeps their last line until all their earlier lines have made sense. A clock shows over their head until then.
- Before someone's last line, they ask you one question about what they've already told you. Get it wrong and come back.

### Kit and access

- Some places are cut off by water, mountains or thicket. Someone has to hand you the kit that crosses it.
- Kit with a `delay` shows as "Requested" under Kit and access in the Notebook and arrives that many days later. When it arrives, the terrain it opens up flashes on the map.
- A `tool` or `vehicle` crosses its terrain anywhere. A `bridge` only spans the moat of the place it leads to.

### Places change

- A place can have a `changed` line. Its person says it once, as news, when you talk to them 30 days or more after your last conversation. It only comes up from month 2, and only once they have said all their other lines.
- It costs the same days as a line and goes in the Notebook tagged "changed". The Goal box sends you back for it when nobody has anything new. If it has a `quiz`, your manager may ask it at a check-in after you've heard it.

### How sure you were

- Every question first asks how sure you are: Guessing, Fairly sure or Certain. Then you answer.
- The Day 90 card has one of eight endings, picked from how you played: whether you talked to people or kept your head down, how often you were certain and wrong, whose story you backed, and how much of the map you walked.
- The Day 90 card charts how sure you said you were in each month against whether you were right, with one sentence on how that changed.

### Collecting, the sidekick and sharing your result

- A map can scatter things to collect on its lines and finds. A counter under the day bar shows how many you have, and the Notebook lists them.
- A map can give you a sidekick. "Ask" (or H) points the way to your goal, always with total confidence. Every so often it points somewhere else. The Day 90 card says how often it was wrong.
- Copy your result, on the Day 90 card, puts your ending and a line about your game on the clipboard to paste anywhere.

## Map format

This example is a complete map that loads.

```json
{
  "brand": { "name": "Your team", "tagline": "Learn the territory", "logo": "logo.svg", "primary": "#2b6f63", "accent": "#f0c05a" },
  "title": "Short title",
  "blurb": "One sentence on what this map covers.",
  "manager": { "name": "Alex", "role": "Your manager" },
  "newHire": { "name": "Jo", "question": { "q": "Some mornings the dashboard looks wrong. Why?", "options": ["The nightly batch failed", "Partners sent data late"], "answer": 0 } },
  "items": [
    { "id": "batch-logs", "name": "The batch logs", "kind": "tool", "crosses": "thicket", "text": "Where the overnight job writes what it did." },
    { "id": "git-history", "name": "Repo access", "kind": "bridge", "crosses": "water", "delay": 12, "text": "Read access to the code and its history." }
  ],
  "regions": [
    {
      "id": "front-door",
      "name": "The front door",
      "district": 1,
      "landmark": "gate",
      "character": { "name": "Mia", "role": "Product analyst", "hat": "party", "later": "Oh! That went straight past you. It'll land." },
      "layers": [
        { "month": 1, "text": "Welcome! *This dashboard* is what everyone looks at on day one.",
          "quiz": { "q": "What does everyone look at on day one?", "options": ["The dashboard", "The rules engine", "The incident log"], "answer": 0 } },
        { "month": 1, "text": "Dev runs *the nightly batch*. Take these batch logs, they'll get you through the thicket.", "reveals": ["nightly"], "grants": ["batch-logs"] },
        { "month": 2, "after": ["nightly"], "text": "Every number here is *a day old*, because of when Dev's batch finishes." }
      ]
    },
    {
      "id": "nightly",
      "name": "The nightly batch",
      "district": 2,
      "landmark": "clock",
      "character": { "name": "Dev", "role": "On call this week", "hat": "nightcap" },
      "requires": "batch-logs",
      "changed": { "text": "It got slower while you were gone. The batch takes *five and a half hours* now.",
        "quiz": { "q": "How long does the batch take now?", "options": ["Five hours", "Five and a half hours"], "answer": 1 } },
      "layers": [
        { "month": 1, "text": "The batch runs at *2am* and recomputes almost everything.",
          "quiz": { "q": "When does the batch run?", "options": ["Midnight", "2am", "6am"], "answer": 1 } },
        { "month": 2, "days": 5, "text": "It takes *five hours* now. The window is six." }
      ]
    }
  ],
  "lookouts": [
    { "id": "wiki", "name": "The wiki", "district": 2, "wrong": "nightly", "text": "Hundreds of pages, most of them last edited by people who have left." }
  ],
  "finds": [
    { "name": "A sticky note", "text": "It says \"ask Ruth\" and nothing else." }
  ]
}
```

Only `regions`, and each region's `id`, `name` and `layers` with a `text` per line, are required. Everything else is optional, so a map written for an older version still loads.

Regions:

- The game places regions itself, the same way every time for the same region ids. The first one is where the player starts, near one side, and can't require anything.
- `district` is 1, 2 or 3 and says how far out the region goes: 1 is near the start (the surface), 2 is further out (the workings), 3 is at the far edges (the history). Left out, it's the earliest `month` among the region's lines. The first region is always 1.
- `landmark` is one of `clock`, `tower`, `graves`, `castle`, `lighthouse`, `tent`, `windmill`, `gate` or `tree`. Left out, or anything else, the game picks one by the region's position in the list.
- `character` has a `name`, a `role`, a `hat` and a `later`. `hat` is one of `party`, `propeller`, `bun`, `nightcap`, `top`, `crown`, `helmet`, `tuft` or `none`. `later` is a short aside the character adds after saying something you couldn't follow yet.
- `requires` is one item id. It puts a moat of the item's terrain around the region.
- `changed` is `{ "text": "...", "quiz": { ... } }`. The `quiz` is optional. It doesn't gate anything: a map plays the same to the end with or without it.

Lines:

- `layers` are the character's lines, in the order they say them. Wrap a key phrase in asterisks (`*a day old*`) to highlight it.
- `month`: 1, 2 or 3, the earliest month the line makes sense. Defaults to 1.
- `after`: region ids whose person you must meet before the line makes sense. Said before then, or before its `month`, the line shows unclear.
- `reveals`: region ids that light up when the line is said.
- `grants`: item ids handed over with the line.
- `days`: how many days the line takes, 0 to 30. Defaults to 3.
- `collect`: optional. A short string, the thing the player collects when the line is said, understood or not.
- `quiz`: `q`, two or more `options`, and `answer` as the index of the right option, counting from 0. Options are shuffled on screen. Quizzes on earlier lines provide the question asked before the last line, and the check-in questions.

Everything else:

- `items`: each needs an `id`, a `name`, a `kind` (`tool`, `vehicle` or `bridge`) and `crosses` (`water`, `mountains` or `thicket`). `delay` is the days between being handed it and it arriving, 0 to 60. Defaults to 0.
- `lookouts`: each needs an `id` (not a region's), a `name` and a `text`. `district` is 1, 2 or 3 and defaults to 1. `wrong` is the id of a region in that district, drawn in the wrong spot until the player finds it.
- `finds`: each needs a `name` and a `text`. A find with `"trap": "meeting"` costs `days` (1 to 7, default 2) the first time the player walks into it. A find with `"trap": "doc"` needs `correctedBy` (a region id) and a `correction`, and may have a `quiz`.
- `epilogue`: optional. One or two sentences shown on the Day 90 card, after the fog lifts.
- `collect`: optional. `{ "label": "Names of the API" }` names the counter. The things to collect are the `collect` strings on lines and finds: a find with `"collect": "..."` hands it over when walked onto. Each distinct string counts once. With none, there is no counter.
- `sidekick`: optional. `{ "name": "your AI", "wrongEvery": 3 }`. Adds an "Ask your AI" button. Every `wrongEvery`th answer (at least 2, default 3) points to another place the player knows about.
- `disputes`: optional. Each is `{ "question", "sides", "right", "truth", "cost" }`. `sides` is exactly two of `{ "region", "text", "claim", "after" }`, from two different regions. `text` is what the person says, in their voice. `claim` is the short plain version shown on the button and in the Notebook. `after` is how many of their lines they say first (default 1). `right` is 0 or 1, the side that turns out true. `truth` is what comes out ten days after the player chooses. `cost` is the days lost for choosing wrong (1 to 7, default 3).
- `reorg`: optional. `{ "name", "text", "day", "days" }`. `day` is when it starts (default 40) and `days` is how long it takes to cross (default 25). Leave it out for no reorg.
- The game places lookouts and finds itself, on ground you can reach with no kit.
- `manager` runs the check-ins. `newHire` has a `name` and a `question` in the same shape as a `quiz`, asked on Day 90.
- `brand` sets the name, tagline, logo and colours of the frame.

The loader plays the map through before you start. It refuses a map where a region can't be reached, or where someone's last line waits on a line that leans on a person you can never meet.

## Tests

`node tests/play.mjs` plays the game in headless Google Chrome and checks it can be finished. It needs Node and Google Chrome, and nothing else. Set `CHROME_PATH` if Chrome isn't in the default macOS location. Pass a map to test your own: `node tests/play.mjs index.html my-map.json`.

No build step and no dependencies. It's one HTML file.
