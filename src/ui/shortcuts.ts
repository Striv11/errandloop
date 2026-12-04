export type ShortcutAction = "add" | "removeLast" | "solve" | "help" | "theme";

export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  /** Tag name of the focused element, if any. */
  targetTag?: string;
  isContentEditable?: boolean;
}

export const SHORTCUTS: readonly {
  keys: string;
  action: ShortcutAction;
  help: string;
}[] = [
  { keys: "A", action: "add", help: "Add a stop at the map centre" },
  { keys: "Delete", action: "removeLast", help: "Remove the last stop" },
  { keys: "S", action: "solve", help: "Re-solve the route" },
  { keys: "T", action: "theme", help: "Cycle theme (system, light, dark)" },
  { keys: "?", action: "help", help: "Show or hide this help" },
];

const TYPING = new Set(["INPUT", "TEXTAREA", "SELECT"]);

/**
 * Map a key event to an action. Returns null while typing in a form control
 * or when a modifier is held, so browser shortcuts and text entry still work.
 */
export function shortcutAction(e: KeyLike): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.isContentEditable || (e.targetTag && TYPING.has(e.targetTag.toUpperCase()))) {
    return null;
  }
  switch (e.key) {
    case "a":
    case "A":
      return "add";
    case "Delete":
      return "removeLast";
    case "s":
    case "S":
      return "solve";
    case "t":
    case "T":
      return "theme";
    case "?":
      return "help";
    default:
      return null;
  }
}
