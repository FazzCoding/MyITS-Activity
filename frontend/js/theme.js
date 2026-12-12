import { t } from "./i18n.js";
import { showToast } from "./toast.js";

export const THEME_STORAGE_KEY = "sinergi_theme";

export function getTheme() {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

export function applyTheme(theme) {
  const normalized = theme === "dark" ? "dark" : "light";
  if (normalized === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }

  try {
    localStorage.setItem(THEME_STORAGE_KEY, normalized);
  } catch {
    // Ignore storage failures in restricted browser modes.
  }
  return normalized;
}

export function toggleTheme() {
  return applyTheme(getTheme() === "dark" ? "light" : "dark");
}

export function getThemeIconSvg(theme) {
  if (theme === "dark") {
    // Sun icon indicates switching back to Light Mode.
    return `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="4"></circle>
        <path d="M12 2v2"></path>
        <path d="M12 20v2"></path>
        <path d="m4.93 4.93 1.41 1.41"></path>
        <path d="m17.66 17.66 1.41 1.41"></path>
        <path d="M2 12h2"></path>
        <path d="M20 12h2"></path>
        <path d="m6.34 17.66-1.41 1.41"></path>
        <path d="m19.07 4.93-1.41 1.41"></path>
      </svg>
    `;
  }

  // Moon icon indicates switching to Dark Mode.
  return `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"></path>
    </svg>
  `;
}

export function updateThemeButton(button) {
  if (!button) {
    return;
  }
  const current = getTheme();
  const nextLabel = current === "dark" ? t("theme.toLight") : t("theme.toDark");
  button.setAttribute("aria-label", nextLabel);
  button.setAttribute("title", nextLabel);
  button.innerHTML = getThemeIconSvg(current);
}

export function bindThemeToggleButton(button) {
  if (!button) {
    return;
  }
  updateThemeButton(button);
  button.addEventListener("click", () => {
    const nextTheme = toggleTheme();
    updateThemeButton(button);
    showToast({
      message: nextTheme === "dark" ? t("toast.themeDark") : t("toast.themeLight"),
      type: "info",
    });
  });
}
