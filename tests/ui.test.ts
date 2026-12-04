import { describe, expect, it } from "vitest";
import { PALETTES, nextThemePref, parseThemePref, resolveTheme } from "../src/ui/theme";
import { SHORTCUTS, shortcutAction } from "../src/ui/shortcuts";

describe("theme", () => {
  it("parses stored preferences defensively", () => {
    expect(parseThemePref("dark")).toBe("dark");
    expect(parseThemePref("light")).toBe("light");
    expect(parseThemePref("purple")).toBe("system");
    expect(parseThemePref(null)).toBe("system");
  });

  it("cycles through every preference and wraps", () => {
    expect(nextThemePref("system")).toBe("light");
    expect(nextThemePref("light")).toBe("dark");
    expect(nextThemePref("dark")).toBe("system");
  });

  it("follows the system only when asked to", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("has a complete palette per theme", () => {
    expect(Object.keys(PALETTES.dark).sort()).toEqual(Object.keys(PALETTES.light).sort());
  });
});

describe("shortcuts", () => {
  it("maps keys case-insensitively", () => {
    expect(shortcutAction({ key: "a" })).toBe("add");
    expect(shortcutAction({ key: "A" })).toBe("add");
    expect(shortcutAction({ key: "s" })).toBe("solve");
    expect(shortcutAction({ key: "Delete" })).toBe("removeLast");
    expect(shortcutAction({ key: "?" })).toBe("help");
    expect(shortcutAction({ key: "t" })).toBe("theme");
    expect(shortcutAction({ key: "x" })).toBeNull();
  });

  it("ignores keys while typing in form controls", () => {
    for (const targetTag of ["INPUT", "textarea", "SELECT"]) {
      expect(shortcutAction({ key: "a", targetTag })).toBeNull();
    }
    expect(shortcutAction({ key: "a", isContentEditable: true })).toBeNull();
    expect(shortcutAction({ key: "a", targetTag: "BUTTON" })).toBe("add");
  });

  it("leaves browser shortcuts alone", () => {
    expect(shortcutAction({ key: "s", ctrlKey: true })).toBeNull();
    expect(shortcutAction({ key: "a", metaKey: true })).toBeNull();
    expect(shortcutAction({ key: "t", altKey: true })).toBeNull();
  });

  it("documents every action it can return", () => {
    const actions = new Set(SHORTCUTS.map((s) => s.action));
    for (const key of ["a", "Delete", "s", "t", "?"]) {
      expect(actions.has(shortcutAction({ key })!)).toBe(true);
    }
  });
});
