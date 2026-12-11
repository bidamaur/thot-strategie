import { describe, expect, it } from "vitest";
import { parseThemePreference, resolveTheme } from "./theme";

describe("préférence de thème", () => {
  it("lit les valeurs persistées valides", () => {
    expect(parseThemePreference("light")).toBe("light");
    expect(parseThemePreference("dark")).toBe("dark");
    expect(parseThemePreference("system")).toBe("system");
  });

  it("le défaut des nouveaux utilisateurs est le thème clair", () => {
    expect(parseThemePreference(null)).toBe("light");
    expect(parseThemePreference(undefined)).toBe("light");
    expect(parseThemePreference("noir")).toBe("light");
  });
});

describe("résolution du thème", () => {
  it("respecte le choix explicite", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("suit le système en mode automatique", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});
