# Fog map

A short fog-of-war exploration game about learning a complex system. It takes 3 to 5 minutes. You arrive on a dark map and walk up to the people who work in each place. What they tell you opens up the map: it lights up other places, hands you tools, vehicles or bridges to reach places cut off by water, mountains or thicket, and some people only tell you more once you've met someone else. The point: the longer you spend in a system, the more it shows you.

The game is a scaffold. The places, people and lines come from a JSON file, which you generate by giving an LLM [PROMPT.md](PROMPT.md) and your own source material (docs, architecture notes, incident write-ups). The frame around the board takes its name, logo and colours from the same file, so you can brand it for your team.

## Play it

Open `index.html` in a browser, or play it at <https://richardofortune.github.io/fog-map/>. It starts with a generic sample map.

- Click the ground or a person to walk there. Arrow keys or WASD also work. The route goes around obstacles.
- Walking up to someone with a "!" over their head starts a conversation. Space, Enter or a click moves it on. Space next to anyone talks to them again.
- The Goal box and the ring on the map tell you where to go next.
- Load your own map with the "Load map JSON" button, or drag a `.json` file onto the page. If you host the files, `index.html?src=path/to/map.json` loads a map from a URL.

## How it plays

- Each line someone tells you earns 10 XP. Levels widen how far you can see.
- When someone mentions another place, that place lights up dimly on the map, with its person visible.
- When someone hands you kit, it goes in your Kit panel and the terrain it opens up flashes on the map. A `tool` or `vehicle` crosses its terrain anywhere. A `bridge` only spans the moat of the place it leads to.
- A line with `after` waits until you've met that other person. The character says so, and the Notebook keeps track.
- Before someone's last line, they ask you one question about what they've already told you. Get it right for 15 XP and the line. Get it wrong and come back.
- Once you've heard everything, the fog lifts off the whole map.

## Map format

```json
{
  "brand": { "name": "Your team", "tagline": "Learn the territory", "logo": "logo.svg", "primary": "#2b6f63", "accent": "#f0c05a" },
  "title": "Short title",
  "blurb": "One sentence on what this map covers.",
  "items": [
    { "id": "batch-logs", "name": "The batch logs", "kind": "tool", "crosses": "thicket", "text": "Where the overnight job writes what it did." }
  ],
  "regions": [
    {
      "id": "front-door",
      "name": "The front door",
      "character": { "name": "Mia", "role": "Product analyst" },
      "layers": [
        { "text": "Welcome! This dashboard is what everyone looks at on day one.",
          "quiz": { "q": "What does everyone look at on day one?", "options": ["The dashboard", "The rules engine", "The incident log"], "answer": 0 } },
        { "text": "Dev runs the nightly batch, south of here. Take these batch logs.", "reveals": ["nightly"], "grants": ["batch-logs"] },
        { "text": "You've met Dev, so you'll get this: every number here is a day old.", "after": ["nightly"] }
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
- `layers` are the character's lines, in the order they say them.
- `reveals`: region ids that light up when the line is said.
- `grants`: item ids handed over with the line.
- `after`: region ids whose person you must meet first.
- `requires` puts a moat of the item's terrain around the region. `crosses` is `water`, `mountains` or `thicket`.
- `quiz` on earlier lines provides the question asked before the last line. `answer` is the index of the right option, and options are shuffled on screen.
- The loader plays the map through before you start. It refuses a map where a region can't be reached, or where a line waits for someone you can never meet.
- `brand`, `character`, `items`, `requires`, `grants`, `reveals`, `after` and `quiz` are all optional.

No build step and no dependencies. It's one HTML file.
