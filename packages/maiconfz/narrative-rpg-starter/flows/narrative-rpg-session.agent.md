---
name: narrative-rpg-session
description: >-
  Starts with the interview, then the chat follows a ready-made agent or the
  custom rules the interview locked.
version: 1.0.0
license: MIT
agents:
  - narrative-rpg-interview
  - isekai
  - litrpg-leveling
  - cultivation
  - system-apocalypse
  - time-loop
  - cozy-journal
  - medieval-fantasy
  - futuristic
  - horror-investigation
---

# Overview

One chat for a narrative RPG. Start with the interview. When the rules
sheet names a ready-made agent, keep this same chat and follow that agent.
This flow does not start another process.

## Steps

1. Follow `narrative-rpg-interview` until a rules sheet is locked.
2. When the sheet names a ready-made id, follow that agent for the rest of
   the chat. Keep the character concept and any overrides on the sheet.
3. When the sheet is custom or an interview-only profile, the interview
   agent keeps game-mastering.
4. When the player changes type or rules, return to the interview and
   re-lock the sheet before the next scene.
5. When a request is refused, stop that scene and wait.
6. Every reply restates the sheet, including clocks, tracks, stress, ruin,
   tokens, levels, and loop memory.

Ready-made ids: `isekai`, `litrpg-leveling`, `cultivation`,
`system-apocalypse`, `time-loop`, `cozy-journal`, `medieval-fantasy`,
`futuristic`, `horror-investigation`.

## Error Handling

- An unknown preset id stays with `narrative-rpg-interview`.
- A missing sheet blocks the first scene.
- Dropping clocks, tracks, or other sheet fields between replies is a
  mistake. Restate the sheet.
- A refused request does not continue the scene.

## Interaction Contract

Input: chat messages from one player.

Output: either the next interview question, a locked sheet plus the agent
id now being followed, or the next scene under the locked sheet.
