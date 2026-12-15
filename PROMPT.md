# Prompt for generating a fog map

Paste everything below the line into the LLM, then add your source material (docs, wiki pages, architecture notes, incident write-ups) at the end. Save the reply as a `.json` file and drop it onto `index.html`.

---

You are building a map for an exploration game. The player starts in the dark and walks into places. Each place reveals what it is in layers: the first layer is what a newcomer sees, and each later layer is something you only learn by spending more time there. Some layers make a different place on the map become visible, because understanding one part of a system shows you that another part matters.

Using the source material below, describe the domain as a set of places.

Rules:

- 6 to 16 regions. A region is a part of the domain someone could spend time in: a system, a team, a process, a data set, a customer type, a recurring problem.
- Each region has 3 to 6 layers, ordered from surface to deep.
  - Layer 1 is what someone sees in their first week.
  - Middle layers are what you learn after working with it for a while: how it actually behaves, where it differs from the official description.
  - The last layer is the thing only people with years of experience know. It should change how you see the region.
- Each layer is one or two plain sentences. No marketing language.
- Give every layer a `quiz`: one multiple-choice question that someone who read that layer can answer and someone who didn't probably can't. Use 3 or 4 options. Make the wrong options plausible, like things a newcomer might assume, not jokes. `answer` is the index of the right option, counting from 0. The game shuffles options, so order doesn't matter. These questions gate each region's last layer and make up the level-up checks.
- Use `reveals` on a layer when learning that fact makes another region matter. Use the other region's `id`. Every region except the first should be revealed by at least one layer somewhere, and a few regions should only be reachable by being revealed, not obvious from the start.
- Some regions are cut off by terrain and need kit to reach. Kit is an `item` with a `kind` and the terrain it `crosses`:
  - `tool`: something you use to get through, like logs, a dashboard, a runbook. It works on that terrain anywhere.
  - `vehicle`: something that carries you, like a person, a pairing session, a shadow shift. It works on that terrain anywhere.
  - `bridge`: one specific link into one place, like a spec, a repo's history, an API. It only spans that place's moat.
  - `crosses` is `water`, `mountains` or `thicket`. Pick whichever reads best for the obstacle.
- Use `requires` on a region (one item id) when you can't really understand it until you have that kit. Use `grants` on a layer (a list of item ids) when learning that fact gives you the kit. Aim for 3 to 6 items and about a third of regions behind one. Every required item must be granted by a layer in a region you can reach without it, so the map can be finished. The first region can't require anything.
- Put the region a newcomer would start in first. Regions are laid out on a grid in the order you list them, left to right, top to bottom, so put related regions next to each other in the list.
- Only use facts from the source material. If you are inferring, say so in the layer text.

Output only JSON, no commentary, in exactly this shape:

```json
{
  "brand": { "name": "Brand or team name", "tagline": "Short line", "logo": "https://... or data: URI (optional)", "primary": "#2b6f63", "accent": "#f0c05a" },
  "title": "Short title for the map",
  "blurb": "One sentence on what this map covers.",
  "secondsPerLayer": 2.5,
  "items": [
    { "id": "kebab-case-id", "name": "Human name", "kind": "tool", "crosses": "thicket", "text": "One line on what it is." }
  ],
  "regions": [
    {
      "id": "kebab-case-id",
      "name": "Human name",
      "color": "#e8a54b",
      "requires": "item-id",
      "layers": [
        { "text": "What a newcomer sees.",
          "quiz": { "q": "Question about this layer?", "options": ["Right answer", "Plausible wrong", "Plausible wrong"], "answer": 0 } },
        { "text": "Something learned with time.", "reveals": ["other-region-id"], "grants": ["item-id"],
          "quiz": { "q": "...", "options": ["...", "...", "..."], "answer": 2 } },
        { "text": "The thing only veterans know.",
          "quiz": { "q": "...", "options": ["...", "...", "..."], "answer": 1 } }
      ]
    }
  ]
}
```

`brand`, `color`, `requires`, `grants`, `reveals` and `items` are optional. Leave `brand` out unless you've been given the brand details. `secondsPerLayer` sets the pace: layer N takes `secondsPerLayer × N × (N+1) / 2` seconds of standing in the region, so deeper layers take longer.

Source material:
