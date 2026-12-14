export const themeOptions = ["System", "Light", "Dark"] as const;
export const defaultTheme = themeOptions[0];
export const themeStorageKey = "otpilot-theme";

export const themeBootstrap = `try {
  const theme = localStorage.getItem("${themeStorageKey}");
  if (theme === "light" || theme === "dark" || theme === "system") {
    document.documentElement.dataset.theme = theme;
  }
} catch {}`;
