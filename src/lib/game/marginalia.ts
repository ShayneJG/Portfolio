/**
 * Marginalia — a tiny platformer that runs across the page itself.
 *
 * The page's own typography (headings, paragraphs, rules, the footer)
 * becomes one-way platforms. A small ink-scribble character runs and
 * jumps between them collecting typographic glyphs scattered across the
 * site. Loaded lazily from the footer button; see the design spec in
 * docs/superpowers/specs/2026-07-09-marginalia-game-design.md.
 */
import {
  glyphsForCurrentPage,
  loadFound,
  saveFound,
  TOTAL_GLYPHS,
  type GlyphSpec,
} from "./glyphs";

const GRAVITY = 2400; // px/s²
const MOVE_SPEED = 280; // px/s
const JUMP_VELOCITY = -760; // px/s → ~120px jump height
const MAX_DT = 0.032; // clamp physics step across tab-switch pauses
const CHAR_W = 22;
const CHAR_H = 28;
const GLYPH_SIZE = 24;
// Forgiving pickup radius — brushing past a glyph should count.
const COLLECT_PAD = 8;
// Platforms thinner than a text line (rules) still need a landable top.
const PLATFORM_SELECTORS =
  "main h1, main h2, main h3, main p, main li, main hr, main .label, footer";

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface LiveGlyph {
  spec: GlyphSpec;
  el: HTMLElement;
  rect: Rect;
  collected: boolean;
}

interface GameState {
  root: HTMLElement;
  charEl: HTMLElement;
  hudCount: HTMLElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  platforms: Rect[];
  docWidth: number;
  docHeight: number;
  glyphs: LiveGlyph[];
  found: Set<string>;
  keys: Set<string>;
  rafId: number;
  lastTime: number;
  resizeTimer: number;
}

let state: GameState | null = null;

/** Whether the game is currently running on this page. */
export function isRunning(): boolean {
  return state !== null;
}

/** Starts the game if stopped, stops it if running. Returns the new running state. */
export function toggle(): boolean {
  if (state) {
    stop();
    return false;
  }
  start();
  return true;
}

/** Spawns the character, HUD, and this page's glyphs, and begins the loop. */
export function start(): void {
  if (state) return;
  injectStyles();

  const root = document.createElement("div");
  root.className = "mg-root";
  root.setAttribute("aria-hidden", "true");

  const charEl = document.createElement("div");
  charEl.className = "mg-char";
  charEl.innerHTML = CHARACTER_SVG;
  root.appendChild(charEl);

  const found = loadFound();
  const glyphs = spawnGlyphs(root, found);

  const hud = document.createElement("div");
  hud.className = "mg-hud";
  const hudCount = document.createElement("span");
  hudCount.className = "mg-hud-count";
  hudCount.textContent = `${found.size}/${TOTAL_GLYPHS}`;
  const hudHint = document.createElement("span");
  hudHint.className = "mg-hud-hint";
  hudHint.textContent = "arrows move · esc quits";
  hud.append(hudCount, hudHint);
  root.appendChild(hud);

  document.body.appendChild(root);

  state = {
    root,
    charEl,
    hudCount,
    x: Math.round(document.documentElement.clientWidth / 2 - CHAR_W / 2),
    y: window.scrollY + 24,
    vx: 0,
    vy: 0,
    facing: 1,
    grounded: false,
    platforms: [],
    docWidth: 0,
    docHeight: 0,
    glyphs,
    found,
    keys: new Set(),
    rafId: 0,
    lastTime: performance.now(),
    resizeTimer: 0,
  };
  scanPlatforms(state);

  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("resize", onResize);
  state.rafId = requestAnimationFrame(tick);
}

/** Tears down all game DOM, listeners, and the animation loop. */
export function stop(): void {
  if (!state) return;
  cancelAnimationFrame(state.rafId);
  window.clearTimeout(state.resizeTimer);
  window.removeEventListener("keydown", onKeyDown);
  window.removeEventListener("keyup", onKeyUp);
  window.removeEventListener("resize", onResize);
  state.root.remove();
  state = null;
}

function spawnGlyphs(root: HTMLElement, found: Set<string>): LiveGlyph[] {
  const live: LiveGlyph[] = [];
  for (const spec of glyphsForCurrentPage()) {
    const anchor = document.querySelector(spec.anchor);
    if (!anchor) continue;
    const a = anchor.getBoundingClientRect();
    const left = a.right + window.scrollX + spec.dx;
    const top = a.top + window.scrollY + spec.dy;
    const el = document.createElement("span");
    el.className = "mg-glyph";
    el.textContent = spec.char;
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    const collected = found.has(spec.id);
    if (collected) el.classList.add("mg-glyph-found");
    root.appendChild(el);
    live.push({
      spec,
      el,
      rect: { left, top, right: left + GLYPH_SIZE, bottom: top + GLYPH_SIZE },
      collected,
    });
  }
  return live;
}

function scanPlatforms(s: GameState): void {
  const rects: Rect[] = [];
  for (const el of document.querySelectorAll(PLATFORM_SELECTORS)) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || (r.height === 0 && el.tagName !== "HR")) continue;
    rects.push({
      left: r.left + window.scrollX,
      top: r.top + window.scrollY,
      right: r.right + window.scrollX,
      bottom: r.bottom + window.scrollY,
    });
  }
  s.platforms = rects;
  s.docWidth = document.documentElement.clientWidth;
  s.docHeight = document.documentElement.scrollHeight;
}

function onKeyDown(e: KeyboardEvent): void {
  if (!state || isFormField(e.target)) return;
  if (e.key === "Escape") {
    stop();
    return;
  }
  const key = normalizeKey(e.key);
  if (!key) return;
  e.preventDefault();
  state.keys.add(key);
}

function onKeyUp(e: KeyboardEvent): void {
  if (!state) return;
  const key = normalizeKey(e.key);
  if (key) state.keys.delete(key);
}

function normalizeKey(key: string): string | null {
  switch (key) {
    case "ArrowLeft":
    case "a":
    case "A":
      return "left";
    case "ArrowRight":
    case "d":
    case "D":
      return "right";
    case "ArrowUp":
    case "w":
    case "W":
    case " ":
      return "jump";
    default:
      return null;
  }
}

function isFormField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  );
}

function onResize(): void {
  if (!state) return;
  window.clearTimeout(state.resizeTimer);
  state.resizeTimer = window.setTimeout(() => {
    if (!state) return;
    scanPlatforms(state);
    // Glyph anchors may have reflowed; reposition them.
    for (const g of state.glyphs) {
      const anchor = document.querySelector(g.spec.anchor);
      if (!anchor) continue;
      const a = anchor.getBoundingClientRect();
      const left = a.right + window.scrollX + g.spec.dx;
      const top = a.top + window.scrollY + g.spec.dy;
      g.rect = { left, top, right: left + GLYPH_SIZE, bottom: top + GLYPH_SIZE };
      g.el.style.left = `${left}px`;
      g.el.style.top = `${top}px`;
    }
  }, 150);
}

function tick(now: number): void {
  const s = state;
  if (!s) return;
  const dt = Math.min((now - s.lastTime) / 1000, MAX_DT);
  s.lastTime = now;

  s.vx = 0;
  if (s.keys.has("left")) {
    s.vx = -MOVE_SPEED;
    s.facing = -1;
  }
  if (s.keys.has("right")) {
    s.vx = MOVE_SPEED;
    s.facing = 1;
  }
  if (s.keys.has("jump") && s.grounded) {
    s.vy = JUMP_VELOCITY;
    s.grounded = false;
  }

  const prevBottom = s.y + CHAR_H;
  s.x = Math.min(Math.max(s.x + s.vx * dt, 4), s.docWidth - CHAR_W - 4);
  s.vy += GRAVITY * dt;
  s.y += s.vy * dt;

  // One-way platforms: land only when falling through a top edge.
  s.grounded = false;
  if (s.vy >= 0) {
    const newBottom = s.y + CHAR_H;
    const left = s.x;
    const right = s.x + CHAR_W;
    let landY = Infinity;
    for (const p of s.platforms) {
      if (right <= p.left || left >= p.right) continue;
      if (prevBottom <= p.top + 1 && newBottom >= p.top && p.top < landY) {
        landY = p.top;
      }
    }
    const floor = s.docHeight - 2;
    if (prevBottom <= floor + 1 && newBottom >= floor && floor < landY) {
      landY = floor;
    }
    if (landY !== Infinity) {
      s.y = landY - CHAR_H;
      s.vy = 0;
      s.grounded = true;
    }
  }
  // Safety net: never leave the document.
  if (s.y + CHAR_H > s.docHeight) {
    s.y = s.docHeight - CHAR_H;
    s.vy = 0;
    s.grounded = true;
  }

  collectTouchedGlyphs(s);
  followWithViewport(s);

  s.charEl.style.transform = `translate(${s.x}px, ${s.y}px) scaleX(${s.facing})`;
  s.charEl.classList.toggle("mg-char-running", s.vx !== 0 && s.grounded);
  s.rafId = requestAnimationFrame(tick);
}

function collectTouchedGlyphs(s: GameState): void {
  const left = s.x;
  const right = s.x + CHAR_W;
  const top = s.y;
  const bottom = s.y + CHAR_H;
  for (const g of s.glyphs) {
    if (g.collected) continue;
    if (
      right < g.rect.left - COLLECT_PAD ||
      left > g.rect.right + COLLECT_PAD ||
      bottom < g.rect.top - COLLECT_PAD ||
      top > g.rect.bottom + COLLECT_PAD
    ) {
      continue;
    }
    g.collected = true;
    s.found.add(g.spec.id);
    saveFound(s.found);
    s.hudCount.textContent = `${s.found.size}/${TOTAL_GLYPHS}`;
    g.el.classList.add("mg-glyph-pop");
    if (s.found.size >= TOTAL_GLYPHS) {
      celebrate(s);
    }
  }
}

function followWithViewport(s: GameState): void {
  const vh = window.innerHeight;
  const topEdge = window.scrollY + 120;
  const bottomEdge = window.scrollY + vh - 160;
  if (s.y < topEdge) {
    window.scrollTo({ top: Math.max(s.y - 120, 0), behavior: "auto" });
  } else if (s.y + CHAR_H > bottomEdge) {
    window.scrollTo({ top: s.y + CHAR_H - vh + 160, behavior: "auto" });
  }
}

function celebrate(s: GameState): void {
  const message = document.createElement("div");
  message.className = "mg-toast";
  message.textContent = "All seven found. The margins are yours.";
  s.root.appendChild(message);
  window.setTimeout(() => message.remove(), 5000);

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  inkSplash(s);
}

function inkSplash(s: GameState): void {
  const canvas = document.createElement("canvas");
  canvas.className = "mg-splash";
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  s.root.appendChild(canvas);

  const originX = s.x + CHAR_W / 2 - window.scrollX;
  const originY = s.y + CHAR_H / 2 - window.scrollY;
  const colors = ["#1c1a17", "#7a2820", "#9c3a2a", "#6e6147"];
  const particles = Array.from({ length: 72 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 72 + Math.random() * 0.4;
    const speed = 140 + Math.random() * 420;
    return {
      x: originX,
      y: originY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 160,
      r: 1.5 + Math.random() * 3.5,
      color: colors[i % colors.length],
      life: 1,
    };
  });

  let last = performance.now();
  const step = (now: number): void => {
    const dt = Math.min((now - last) / 1000, MAX_DT);
    last = now;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of particles) {
      p.life -= dt * 0.7;
      if (p.life <= 0) continue;
      alive = true;
      p.vy += 900 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.max(p.life, 0);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    if (alive) {
      requestAnimationFrame(step);
    } else {
      canvas.remove();
    }
  };
  requestAnimationFrame(step);
}

const CHARACTER_SVG = `
<svg viewBox="0 0 22 28" width="22" height="28" xmlns="http://www.w3.org/2000/svg">
  <g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
    <circle cx="11" cy="6.5" r="4.6" />
    <path d="M11 11.5 V 18" />
    <path d="M11 13.5 L 5.5 16.5" />
    <path d="M11 13.5 L 16.5 15.5" />
    <path d="M11 18 L 7 26" />
    <path d="M11 18 L 15 25" />
  </g>
  <circle cx="12.8" cy="5.8" r="1" fill="currentColor" />
</svg>`;

function injectStyles(): void {
  if (document.getElementById("mg-styles")) return;
  const style = document.createElement("style");
  style.id = "mg-styles";
  style.textContent = `
.mg-root {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 0;
  overflow: visible;
  z-index: 90;
  pointer-events: none;
}
.mg-char {
  position: absolute;
  top: 0;
  left: 0;
  width: 22px;
  height: 28px;
  color: var(--ink);
  will-change: transform;
}
.mg-char-running svg {
  animation: mg-bob 0.22s ease-in-out infinite alternate;
}
@keyframes mg-bob {
  from { transform: translateY(0); }
  to { transform: translateY(-2px); }
}
.mg-glyph {
  position: absolute;
  font-family: var(--font-serif);
  font-size: 24px;
  line-height: 1;
  color: var(--accent);
  animation: mg-float 2.2s ease-in-out infinite alternate;
}
@keyframes mg-float {
  from { transform: translateY(0); }
  to { transform: translateY(-6px); }
}
.mg-glyph-found {
  opacity: 0.22;
  animation: none;
}
.mg-glyph-pop {
  animation: mg-pop 0.5s ease-out forwards;
}
@keyframes mg-pop {
  from { transform: scale(1); opacity: 1; }
  to { transform: scale(2.2) translateY(-14px); opacity: 0; }
}
.mg-hud {
  position: fixed;
  bottom: 14px;
  right: 14px;
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 6px 12px;
  background: var(--cream-soft);
  border: 1px solid var(--rule);
  border-radius: 3px;
  font-family: var(--font-sans);
  letter-spacing: 0.05em;
}
.mg-hud-count {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}
.mg-hud-hint {
  font-size: 10px;
  color: var(--ink-muted);
}
.mg-toast {
  position: fixed;
  top: 52px;
  left: 50%;
  transform: translateX(-50%);
  padding: 10px 18px;
  background: var(--cream-soft);
  border: 1px solid var(--rule);
  border-radius: 3px;
  font-family: var(--font-serif);
  font-style: italic;
  font-size: 16px;
  color: var(--ink);
  animation: mg-toast-fade 5s ease-in-out forwards;
}
@keyframes mg-toast-fade {
  0% { opacity: 0; }
  8% { opacity: 1; }
  80% { opacity: 1; }
  100% { opacity: 0; }
}
.mg-splash {
  position: fixed;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
}
@media (prefers-reduced-motion: reduce) {
  .mg-glyph,
  .mg-char-running svg {
    animation: none;
  }
}
`;
  document.head.appendChild(style);
}
