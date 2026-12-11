// Browser keyboard → SDL 1.2 SDLKey numbers (the values the game compares with).
// Letters use the character of the key (e.key), so "z" is the key labelled Z on
// any Latin keyboard layout. Other keys, and letters on non-Latin layouts, use
// the physical key (e.code).
const MAP: Record<string, number> = {
  Backspace: 8, Tab: 9, Enter: 13, Pause: 19, Escape: 27, Space: 32,
  Quote: 39, Comma: 44, Minus: 45, Period: 46, Slash: 47, Semicolon: 59, Equal: 61,
  BracketLeft: 91, Backslash: 92, BracketRight: 93, Backquote: 96, Delete: 127,
  NumpadDecimal: 266, NumpadDivide: 267, NumpadMultiply: 268, NumpadSubtract: 269,
  NumpadAdd: 270, NumpadEnter: 13, NumpadEqual: 272, // Numpad Enter works as Return
  ArrowUp: 273, ArrowDown: 274, ArrowRight: 275, ArrowLeft: 276,
  Insert: 277, Home: 278, End: 279, PageUp: 280, PageDown: 281,
  NumLock: 300, CapsLock: 301, ScrollLock: 302, ShiftRight: 303, ShiftLeft: 304,
  ControlRight: 305, ControlLeft: 306, AltRight: 307, AltLeft: 308,
  MetaLeft: 311, MetaRight: 312, OSLeft: 311, OSRight: 312, IntlBackslash: 60,
  PrintScreen: 316, ContextMenu: 319,
};

/** SDLK_UNKNOWN: a key the game does not know. It has no pressed state. */
export const K_UNKNOWN = 0;

export function sdlKey(code: string, key: string): number {
  if (/^[a-z]$/i.test(key)) return key.toLowerCase().charCodeAt(0); // K_a..K_z = 97..122
  if (code in MAP) return MAP[code];
  let m = /^Key([A-Z])$/.exec(code);
  if (m) return m[1].toLowerCase().charCodeAt(0);
  m = /^Digit([0-9])$/.exec(code);
  if (m) return 48 + Number(m[1]);
  m = /^Numpad([0-9])$/.exec(code);
  if (m) return 256 + Number(m[1]); // K_KP0..K_KP9
  m = /^F([0-9]{1,2})$/.exec(code);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 15) return 281 + Number(m[1]); // K_F1 = 282
  return K_UNKNOWN;
}

const isMeta = (code: string): boolean => /^(Meta|OS)(Left|Right)$/.test(code);
const MODIFIER_OR_SYSTEM = /^(Shift|Control|Alt|Meta|OS)(Left|Right)$|^(CapsLock|NumLock|ScrollLock|PrintScreen|ContextMenu|Pause|Tab|Escape|F\d+)$/;

/**
 * The game's own key handling must not trigger browser actions (scrolling,
 * focus moves, Firefox Quick Find). Browser shortcuts (Ctrl, Cmd, Alt) and the
 * function keys (reload, full screen, dev tools) keep working.
 */
export function blocksDefault(e: KeyboardEvent): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey && !/^F\d+$/.test(e.code);
}

/** Keys that start the game from the black screen: plain keys only, not shortcuts or system keys. */
export function isLaunchKey(e: KeyboardEvent): boolean {
  return !e.ctrlKey && !e.metaKey && !e.altKey && !MODIFIER_OR_SYSTEM.test(e.code);
}

/** Tracks which SDL key each physical key sent, so that its key-up always matches its key-down. */
export class KeyMapper {
  private readonly held = new Map<string, number>();

  /** A key-down: the SDL key to post, or null when the key is already down. */
  down(e: KeyboardEvent): number | null {
    if (this.held.has(e.code)) return null;
    const k = sdlKey(e.code, e.key);
    this.held.set(e.code, k);
    return k;
  }

  /** A key-up: the SDL keys to release. */
  up(e: KeyboardEvent): number[] {
    const k = this.held.get(e.code) ?? sdlKey(e.code, e.key);
    this.held.delete(e.code);
    const out = [k];
    // macOS: while Cmd is down the browser sends no key-up for other keys.
    // Release them with Cmd, so that no key stays down in the game.
    if (isMeta(e.code)) out.push(...this.releaseAll());
    return out;
  }

  /** Release every held key (focus loss). Unknown keys have no state, so they are skipped. */
  releaseAll(): number[] {
    const out = [...this.held.values()].filter((k) => k !== K_UNKNOWN);
    this.held.clear();
    return out;
  }

  clear(): void {
    this.held.clear();
  }
}
