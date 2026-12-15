# Fog map

A small fog-of-war exploration game for learning a complex system. You start on a map hidden under fog. Land lights up as your unit walks into it and stays dimly visible once you've moved on. Places reveal more about themselves the longer you stay in them. Some facts light up other places elsewhere on the map, and some give you the kit (a tool, a vehicle, a bridge) you need to get across water, mountains or thicket into places you couldn't reach before.

The game is a scaffold. The content comes from a JSON file, which you generate by giving an LLM [PROMPT.md](PROMPT.md) and your own source material (docs, architecture notes, incident write-ups). The frame around the board takes its name, logo and colours from the same file, so you can brand it for your team.

## Run it

Open `index.html` in a browser. It starts with a generic sample map. Or play it at https://richardofortune.github.io/fog-map/

- Move with the arrow keys or WASD, or click a spot to walk there. Clicking finds a route around obstacles.
- Load your own map with the "Load map JSON" button, or drag a `.json` file onto the page.
- If you host the files, `index.html?src=path/to/map.json` loads a map from a URL.

## Map format

```json
{
  "brand": { "name": "Your team", "tagline": "Learn the territory", "logo": "logo.svg", "primary": "#2b6f63", "accent": "#f0c05a" },
  "title": "Short title",
  "blurb": "One sentence on what this map covers.",
  "secondsPerLayer": 2.5,
  "items": [
    { "id": "batch-logs", "name": "The batch logs", "kind": "tool", "crosses": "thicket", "text": "Where the overnight job writes what it did." }
  ],
  "regions": [
    {
      "id": "front-door",
      "name": "The front door",
      "layers": [
        { "text": "What a newcomer sees.",
          "quiz": { "q": "What does everyone see on day one?", "options": ["A dashboard", "The rules engine", "The incident log"], "answer": 0 } },
        { "text": "Something learned with time.", "reveals": ["nightly"], "grants": ["batch-logs"],
          "quiz": { "q": "...", "options": ["...", "...", "..."], "answer": 1 } }
      ]
    },
    {
      "id": "nightly",
      "name": "The nightly batch",
      "requires": "batch-logs",
      "layers": [ { "text": "..." } ]
    }
  ]
}
```

- Regions are laid out on a grid in the order they're listed. The first one is where the player starts and can't require anything.
- Entering a region unlocks its first layer. Layer N needs `secondsPerLayer × N × (N+1) / 2` seconds standing in the region, so deeper layers take longer.
- `reveals` lists region ids that become visible on the map when that layer unlocks.
- `grants` lists item ids you get when that layer unlocks.
- `requires` puts a moat of the item's terrain around the region.
- Items have a `kind`:
  - A `tool` or `vehicle` lets you cross its terrain anywhere.
  - A `bridge` only spans the moat of the regions that require it.
- `crosses` is `water`, `mountains` or `thicket`.
- The loader refuses a map where some region can never be reached. That happens when nothing reachable grants the item it requires.
- `brand`, `color`, `quiz`, `items`, `requires`, `grants` and `reveals` are all optional. `answer` is the index of the right option. Options are shuffled on screen.

## Levels and quizzes

- Each layer you unlock earns 10 XP. Level N needs 30 × N XP.
- When the XP bar fills, a level-up check asks up to three questions on layers you've already unlocked. Two of three right and you level up, which widens how far you can see. Miss it and the bar drops back to 70%, so you explore a bit more and try again.
- A region's last layer is gated by one question about its earlier layers. Get it right for 15 XP and the layer. Get it wrong and you have to wait there again before the next try.
- Answer with the mouse or the number keys.

No build step and no dependencies. It's one HTML file.
