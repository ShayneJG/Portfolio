# Marginalia — hidden page platformer

Date: 2026-07-09
Status: approved

## Summary

A small, easily discoverable easter-egg game for the portfolio. A "play"
button in the site footer (desktop only) spawns a tiny ink-scribble
character that runs and jumps across the page, using the site's own
typography as platforms. Seven typographic glyphs are hidden across the
site's pages; collecting all seven triggers an ink-splash flourish.

## Decisions (from brainstorm)

- Discovery: visible footer button, not a secret code.
- Game type: collectible platformer (option B) — glyphs give visitors a
  reason to explore every page, so the game doubles as a portfolio tour.
- Scope: all top-level pages (option A) — progress persists in
  localStorage, counter HUD shows e.g. "3/7".
- Completion reward: visual flourish only (option C) — canvas ink-splash
  burst plus a short message. No secret page.
- Mobile: hidden (option A) — button only appears on devices with a fine
  pointer and enough width. Keyboard is required to play.

## Architecture

- **One vanilla TS module, no dependencies.** `src/lib/game/marginalia.ts`
  holds the engine (physics, character, HUD, splash); `src/lib/game/glyphs.ts`
  holds the per-page glyph placement config.
- **Lazy loading.** The footer renders the button and a tiny click handler.
  The game module is `import()`ed on first click, so normal visitors pay
  nothing.
- **Character** is an absolutely-positioned element containing an inline
  SVG scribble figure, moved with `transform` inside a
  `requestAnimationFrame` loop. It lives in document coordinates; the
  window scrolls to follow it.
- **Platforms are the page itself.** On start (and on resize) the engine
  queries headings, paragraphs, rules, labels, and the footer inside the
  live DOM and converts their bounding rects into one-way platforms
  (collide only when falling from above). The document floor is the final
  ground.
- **Physics**: simple gravity + AABB collision. Run, jump, fall. ~100 lines.
- **Glyphs**: config keyed by pathname (with the Astro `base` stripped).
  Seven glyphs across `/`, `/about`, `/work`, `/side-projects`,
  `/writing`, `/contact`. Each entry: id, glyph character, anchor CSS
  selector, x/y offset. Collected ids live in a localStorage set.
- **Completion**: when the seventh glyph is collected, a full-viewport
  canvas fires an ink-splash particle burst in the site palette plus a
  short message. Under `prefers-reduced-motion` the burst is replaced by
  a plain fading message.

## Behaviour

- Arrow keys / WASD move, Up/W/Space jumps. Esc (or the button again)
  quits and removes all game DOM.
- Key handling only preventDefaults while the game is active, and never
  when focus is in an input/textarea/select (the contact form).
- Already-collected glyphs render faded on revisit.
- Page navigation is a normal full page load; the game deactivates and
  progress persists.
- Game DOM is `aria-hidden`; the button has a descriptive `aria-label`.
- Button hidden unless `(hover: hover) and (pointer: fine)` and viewport
  ≥ 720px.

## Testing

`astro check` typecheck, `astro build`, and a manual/scripted browser
playtest: spawn, run, jump onto a heading, collect a glyph, reload and
confirm persistence, collect all seven and confirm the splash, Esc cleanup,
contact-form typing unaffected.
