# Fog map

A short fog-of-war game about your first 90 days in a new job. You start on Day 1 on a dark map and walk up to the people who work in each place. Everything you do uses up days. What people tell you opens up the map: it lights up other places, gets you access to places cut off by water, mountains or thicket, and some people only tell you more in a later month or once you've met someone else. Your manager checks in at Day 30 and Day 60. On Day 90 a new starter asks you a question. The point: the first 90 days are fog, and it lifts as you spend time in the system.

The game is a scaffold. The places, people and lines come from a JSON file, which you generate by giving an LLM [PROMPT.md](PROMPT.md) and your own source material (docs, architecture notes, incident write-ups). The frame around the board takes its name, logo and colours from the same file, so you can brand it for your team.

## Play it

Open `index.html` in a browser, or play it at <https://richardofortune.github.io/fog-map/>. It starts with a generic sample map.

- People are silly on purpose: each one has a hat, a habit and a voice. The Sound button turns the voice blips off.
- Click the ground or a person to walk there. Arrow keys or WASD also work. The route goes around obstacles.
- Walking up to someone with a "!" over their head starts a conversation. Space, Enter or a click moves it on. Space next to anyone talks to them again.
- The Goal box and the ring on the map tell you where to go next.
- "Get on with the job" skips a week. Use it when you're waiting for access or for someone to have more to say.
- Load your own map with the "Load map JSON" button, or drag a `.json` file onto the page. If you host the files, `index.html?src=path/to/map.json` loads a map from a URL.

## How it plays

- Each line someone tells you takes 3 days. Every 15 tiles you walk takes a day. The day counter is at the top right of the board.
- How far you can see grows over the 90 days.
- Each line belongs to month 1, 2 or 3. A character won't say a month 2 line until Day 31. They tell you to come back, and a clock shows over their head.
- When someone mentions another place, that place lights up dimly on the map, with its person visible.
- When someone hands you kit with a `delay`, it shows as "Requested" in the Kit and access panel and arrives that many days later. When it arrives, the terrain it opens up flashes on the map. A `tool` or `vehicle` crosses its terrain anywhere. A `bridge` only spans the moat of the place it leads to.
- A line with `after` waits until you've met that other person. The character says so, and the Notebook keeps track.
- Before someone's last line, they ask you one question about what they've already told you. Get it wrong and come back.
- On Day 30 and Day 60 your manager checks in. The map shows what you've seen against the whole map, and the links you've found between places. They ask two questions about things you've been told.
- On Day 90 the new starter asks their question, the fog lifts off the whole map, and the links you didn't find show as dotted lines.

## Map format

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
      "character": { "name": "Mia", "role": "Product analyst", "hat": "party", "later": "Oh! Not yet, new friend!" },
      "layers": [
        { "month": 1, "text": "Welcome! This dashboard is what everyone looks at on day one.",
          "quiz": { "q": "What does everyone look at on day one?", "options": ["The dashboard", "The rules engine", "The incident log"], "answer": 0 } },
        { "month": 1, "text": "Dev runs the nightly batch, south of here. Take these batch logs.", "reveals": ["nightly"], "grants": ["batch-logs"] },
        { "month": 2, "text": "You've met Dev, so you'll get this: every number here is a day old.", "after": ["nightly"] }
      ]
    },
    {
      "id": "nightly",
      "name": "The nightly batch",
      "character": { "name": "Dev", "role": "On call this week" },
      "requires": "batch-logs",
      "layers": [ { "text": "..." } ]
    }
  ]
}
```

- Regions are laid out on a grid in the order they're listed. The first one is where the player starts and can't require anything.
- `layers` are the character's lines, in the order they say them. Wrap a key phrase in asterisks (`*a day old*`) to highlight it.
- `hat` is one of `party`, `propeller`, `bun`, `nightcap`, `top`, `crown`, `helmet`, `tuft` or `none`. `later` is what the character says when they won't tell you more yet.
- `reveals`: region ids that light up when the line is said.
- `grants`: item ids handed over with the line.
- `after`: region ids whose person you must meet first.
- `month`: 1, 2 or 3, the earliest month the line is said. Defaults to 1.
- `days`: how many days the line takes. Defaults to 3.
- `delay` on an item: days between being handed it and it arriving. Defaults to 0.
- `manager` runs the check-ins. `newHire` asks the Day 90 question.
- `requires` puts a moat of the item's terrain around the region. `crosses` is `water`, `mountains` or `thicket`.
- `quiz` on earlier lines provides the question asked before the last line. `answer` is the index of the right option, and options are shuffled on screen.
- The loader plays the map through before you start. It refuses a map where a region can't be reached, or where a line waits for someone you can never meet.
- Everything except `regions` and each line's `text` is optional.

No build step and no dependencies. It's one HTML file.
