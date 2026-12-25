/** "auto" follows the device and is never saved. */
export const THEMES = ["auto", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = "kf_theme";
/** The page background, also for the bar of the browser. */
export const PAGE = { light: "#fbf5e8", dark: "#1b121d" };

export const readTheme = (value: string | undefined): Theme =>
  value === "light" || value === "dark" ? value : "auto";

/** Shows the look at once and remembers it for a year. */
export function applyTheme(theme: Theme): void {
  const age = theme === "auto" ? 0 : 60 * 60 * 24 * 365;
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${age}; samesite=lax`;
  if (theme === "auto") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}
