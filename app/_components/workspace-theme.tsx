"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import type { Settings } from "../../lib/model";
import { defaultTheme, themeOptions, themeStorageKey } from "../../lib/theme";
import { WorkspaceSelect } from "./workspace-select";

type Theme = Settings["theme"];

function subscribe(update: () => void) {
  window.addEventListener(themeStorageKey, update);
  return () => window.removeEventListener(themeStorageKey, update);
}

function readTheme(): Theme | null {
  const value = document.documentElement.dataset.theme;
  if (value === "dark") return "Dark";
  if (value === "light") return "Light";
  return value === "system" ? "System" : null;
}

export function useWorkspaceTheme(fallback: Theme = defaultTheme) {
  const theme = useSyncExternalStore(subscribe, readTheme, () => null) ?? fallback;
  useEffect(() => {
    if (!readTheme()) document.documentElement.dataset.theme = fallback.toLowerCase();
  }, [fallback]);
  return theme;
}

export function setWorkspaceTheme(theme: Theme) {
  const value = theme.toLowerCase();
  document.documentElement.dataset.theme = value;
  try { localStorage.setItem(themeStorageKey, value); } catch { /* Apply the theme for this page if storage is unavailable. */ }
  window.dispatchEvent(new Event(themeStorageKey));
}

export function ThemePicker({ theme }: { theme: Theme }) {
  const Icon = { System: Monitor, Light: Sun, Dark: Moon }[theme];
  return <WorkspaceSelect label={`Color theme: ${theme}`} className="size-9 min-h-9 justify-center p-0 [&>svg:last-child]:hidden"
    icon={<Icon size={18} aria-hidden />} value={theme} options={themeOptions} onValueChange={(value) => {
    const choice = themeOptions.find((theme) => theme === value);
    if (choice) setWorkspaceTheme(choice);
  }} />;
}
