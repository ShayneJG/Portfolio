/**
 * Placement config and persistence for the marginalia collectibles.
 *
 * Glyphs are keyed by pathname (with the Astro base stripped) so the
 * engine can look up what belongs on the current page. Positions are
 * expressed as an anchor selector plus a pixel offset from the anchor's
 * top-left corner, which keeps them attached to real page content at
 * any viewport width.
 */
export interface GlyphSpec {
  /** Stable id stored in localStorage once collected. */
  id: string;
  /** The typographic character rendered on the page. */
  char: string;
  /** CSS selector for the element the glyph floats near. */
  anchor: string;
  /** Horizontal offset from the anchor's right edge, in px. */
  dx: number;
  /** Vertical offset from the anchor's top edge, in px (negative = above). */
  dy: number;
}

export const TOTAL_GLYPHS = 7;

const STORAGE_KEY = "marginalia:found";

export const GLYPHS_BY_PATH: Record<string, GlyphSpec[]> = {
  "/": [
    { id: "home-pilcrow", char: "¶", anchor: "main h1", dx: 6, dy: -84 },
    { id: "home-asterism", char: "※", anchor: ".about-writing", dx: -80, dy: -78 },
  ],
  "/about": [
    { id: "about-section", char: "§", anchor: "main h1", dx: 6, dy: -84 },
  ],
  "/work": [
    { id: "work-dagger", char: "†", anchor: "main h1", dx: 6, dy: -84 },
  ],
  "/side-projects": [
    { id: "side-projects-diesis", char: "‡", anchor: "main h1", dx: 6, dy: -84 },
  ],
  "/writing": [
    { id: "writing-fleuron", char: "❦", anchor: "main h1", dx: 6, dy: -84 },
  ],
  "/contact": [
    { id: "contact-therefore", char: "∴", anchor: "main h1", dx: 6, dy: -84 },
  ],
};

/**
 * Returns the glyphs configured for the current page, normalising away
 * the deploy base path (e.g. /Portfolio on GitHub Pages) and any
 * trailing slash.
 */
export function glyphsForCurrentPage(): GlyphSpec[] {
  const base = import.meta.env.BASE_URL.replace(/\/$/, "");
  let path = window.location.pathname;
  if (base && path.startsWith(base)) path = path.slice(base.length);
  path = path.replace(/\/$/, "") || "/";
  return GLYPHS_BY_PATH[path] ?? [];
}

/**
 * Loads the set of collected glyph ids. localStorage may be unavailable
 * (private browsing, blocked storage) — the game then simply starts from
 * zero each visit, which is an acceptable degradation.
 */
export function loadFound(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

/** Persists the set of collected glyph ids; no-op if storage is unavailable. */
export function saveFound(found: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...found]));
  } catch {
    // Storage unavailable — progress lives only for this page view.
  }
}
