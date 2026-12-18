import { getCurrentUser, renderNavbar } from "./auth.js";
import { escapeHtml, getCategoryIconSvg, getCategoryLabel } from "./config.js";
import { t } from "./i18n.js";
import {
  ACCENT_OPTIONS,
  applyAccent,
  getAccent,
  getSavedInterests,
  saveInterests,
} from "./theme.js";
import { showToast } from "./toast.js";

const CHECK_ICON_SVG = `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
`;

const INTEREST_ITEMS = [
  { id: "minat_bakat", descKey: "personalization.descMinat" },
  { id: "kewirausahaan", descKey: "personalization.descKwu" },
  { id: "manajerial", descKey: "personalization.descManajerial" },
  { id: "keilmiahan", descKey: "personalization.descKeilmiahan" },
];

const accentGrid = document.getElementById("accent-picker-grid");
const interestsGrid = document.getElementById("interests-picker-grid");
const interestsSummary = document.getElementById("interests-summary");
const resetInterestsBtn = document.getElementById("reset-interests-btn");

function renderAccentPicker() {
  const activeAccent = getAccent();
  accentGrid.innerHTML = ACCENT_OPTIONS.map((option) => {
    const isSelected = option.id === activeAccent;
    const label = t(option.labelKey);
    return `
      <div class="accent-item${isSelected ? " is-selected" : ""}">
        <button
          type="button"
          class="accent-swatch-btn${isSelected ? " is-selected" : ""}"
          style="--swatch-color: ${option.swatch};"
          data-accent-choice="${option.id}"
          aria-label="${escapeHtml(label)}"
          aria-pressed="${String(isSelected)}"
          title="${escapeHtml(label)}"
        >
          ${isSelected ? CHECK_ICON_SVG : ""}
        </button>
        <span class="accent-swatch-label">${escapeHtml(label)}</span>
      </div>
    `;
  }).join("");
}

function renderInterestsPicker() {
  const saved = new Set(getSavedInterests());

  interestsGrid.innerHTML = INTEREST_ITEMS.map((item) => {
    const isSelected = saved.has(item.id);
    const label = getCategoryLabel(item.id);
    const desc = t(item.descKey);
    return `
      <button
        type="button"
        class="interest-card${isSelected ? " is-selected" : ""}"
        data-interest-choice="${item.id}"
        aria-pressed="${String(isSelected)}"
      >
        <div class="interest-card-main">
          <span class="category-icon-box category-icon-box--${item.id}">
            ${getCategoryIconSvg(item.id)}
          </span>
          <div>
            <span class="choice-card-title">${escapeHtml(label)}</span>
            <span class="choice-card-desc">${escapeHtml(desc)}</span>
          </div>
        </div>
        <span class="interest-check" aria-hidden="true">
          ${isSelected ? CHECK_ICON_SVG : ""}
        </span>
      </button>
    `;
  }).join("");

  const count = saved.size;
  interestsSummary.textContent = count > 0
    ? t("personalization.selectedCount", { count })
    : t("personalization.noneSelected");
  resetInterestsBtn.disabled = count === 0;
}

function bindEvents() {
  accentGrid.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-accent-choice]");
    if (!btn) {
      return;
    }
    const targetAccent = btn.dataset.accentChoice;
    if (!targetAccent || targetAccent === getAccent()) {
      return;
    }
    const nextAccent = applyAccent(targetAccent);
    const matched = ACCENT_OPTIONS.find((item) => item.id === nextAccent);
    renderAccentPicker();
    showToast({
      message: t("toast.accentUpdated", {
        accent: matched ? t(matched.labelKey) : nextAccent,
      }),
      type: "info",
    });
  });

  interestsGrid.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-interest-choice]");
    if (!btn) {
      return;
    }
    const cat = btn.dataset.interestChoice;
    if (!cat) {
      return;
    }
    const current = new Set(getSavedInterests());
    if (current.has(cat)) {
      current.delete(cat);
    } else {
      current.add(cat);
    }
    saveInterests(Array.from(current));
    renderInterestsPicker();
    showToast({
      message: t("toast.interestsSaved"),
      type: "success",
    });
  });

  resetInterestsBtn.addEventListener("click", () => {
    saveInterests([]);
    renderInterestsPicker();
    showToast({
      message: t("toast.interestsReset"),
      type: "info",
    });
  });

  window.addEventListener("sinergi:langchange", () => {
    renderAccentPicker();
    renderInterestsPicker();
  });
}

async function init() {
  const user = await getCurrentUser();
  renderNavbar(user, "personalization");
  renderAccentPicker();
  renderInterestsPicker();
  bindEvents();
}

init();
