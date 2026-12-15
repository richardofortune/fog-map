# Fog map

A small fog-of-war exploration game for learning a complex system. You walk into a dark map. Places light up when you reach them, and the longer you stay in one, the more it reveals about itself. Some of those facts light up other places elsewhere on the map, because understanding one part of a system shows you that another part matters.

The game is a scaffold. The content comes from a JSON file, which you generate by giving an LLM [PROMPT.md](PROMPT.md) and your own source material (docs, architecture notes, incident write-ups).

## Run it

Open `index.html` in a browser. It starts with a generic sample map.

- Move with the arrow keys or WASD, or click a spot to walk there.
- Load your own map with the "Load map JSON" button, or drag a `.json` file onto the page.
- If you host the files, `index.html?src=path/to/map.json` loads a map from a URL.

## Map format

```json
{
  "title": "Short title",
  "blurb": "One sentence on what this map covers.",
  "secondsPerLayer": 2.5,
  "regions": [
    {
      "id": "front-door",
      "name": "The front door",
      "color": "#e8a54b",
      "layers": [
        { "text": "What a newcomer sees.",
          "quiz": { "q": "What does everyone see on day one?", "options": ["A dashboard", "The rules engine", "The incident log"], "answer": 0 } },
        { "text": "Something learned with time.", "reveals": ["nightly"],
          "quiz": { "q": "...", "options": ["...", "...", "..."], "answer": 1 } },
        { "text": "The thing only veterans know.",
          "quiz": { "q": "...", "options": ["...", "...", "..."], "answer": 2 } }
      ]
    }
  ]
}
```

- Regions are laid out on a grid in the order they're listed. The first one is where the player starts.
- Entering a region unlocks its first layer. Layer N needs `secondsPerLayer × N × (N+1) / 2` seconds standing in the region, so deeper layers take longer.
- `reveals` lists region ids that become visible on the map when that layer unlocks.
- `color` is optional.
- `quiz` is optional per layer. `answer` is the index of the right option.

## Levels and quizzes

- Each layer you unlock earns 10 XP. Level N needs 30 × N XP.
- When the XP bar fills, a level-up check asks up to three questions on layers you've already unlocked. Two of three right and you level up, which widens how far you can see in the dark. Miss it and the bar drops back to 70%, so you explore a bit more and try again.
- A region's last layer is gated by one question about its earlier layers. Get it right for 15 XP and the layer. Get it wrong and you have to wait there again before the next try.
- Answer with the mouse or the number keys.

No build step and no dependencies. It's one HTML file.
