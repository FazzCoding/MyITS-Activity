import { getCurrentUser, renderNavbar } from "./auth.js";
import { getLang, setLang, t } from "./i18n.js";
import { applyTheme, getTheme } from "./theme.js";
import { showToast } from "./toast.js";

const themeButtons = Array.from(document.querySelectorAll("button[data-theme-choice]"));
const langButtons = Array.from(document.querySelectorAll("button[data-lang-choice]"));

function syncSelectionStates() {
  const currentTheme = getTheme();
  const currentLang = getLang();

  themeButtons.forEach((btn) => {
    const isSelected = btn.dataset.themeChoice === currentTheme;
    btn.classList.toggle("is-selected", isSelected);
    btn.setAttribute("aria-checked", String(isSelected));
  });

  langButtons.forEach((btn) => {
    const isSelected = btn.dataset.langChoice === currentLang;
    btn.classList.toggle("is-selected", isSelected);
    btn.setAttribute("aria-checked", String(isSelected));
  });
}

function bindEvents() {
  themeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetTheme = btn.dataset.themeChoice;
      if (!targetTheme || targetTheme === getTheme()) {
        return;
      }
      const nextTheme = applyTheme(targetTheme);
      syncSelectionStates();
      showToast({
        message: nextTheme === "dark" ? t("toast.themeDark") : t("toast.themeLight"),
        type: "info",
      });
    });
  });

  langButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetLang = btn.dataset.langChoice;
      if (!targetLang || targetLang === getLang()) {
        return;
      }
      const nextLang = setLang(targetLang);
      syncSelectionStates();
      showToast({
        message: nextLang === "en" ? t("toast.langEn") : t("toast.langId"),
        type: "info",
      });
    });
  });

  window.addEventListener("sinergi:langchange", syncSelectionStates);
}

async function init() {
  const user = await getCurrentUser();
  renderNavbar(user, "settings");
  syncSelectionStates();
  bindEvents();
}

init();
