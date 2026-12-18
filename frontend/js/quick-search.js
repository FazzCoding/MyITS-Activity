import { apiRequest } from "./api.js";
import { escapeHtml, getCategoryLabel, getTypeLabel } from "./config.js";
import { t } from "./i18n.js";

const SEARCH_ICON_SVG = `
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="8"></circle>
    <path d="m21 21-4.3-4.3"></path>
  </svg>
`;

const MODAL_ID = "quick-search-modal";
const MAX_ITEMS_PER_GROUP = 5;

let currentUserRef = null;
let isModalOpen = false;
let isBoundGlobal = false;
let lastFocusedElement = null;
let activeResultIndex = 0;
let flatResults = [];

let cacheState = {
  loaded: false,
  loading: false,
  events: [],
  teams: [],
};

function getShortcutLabel() {
  const isMac = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");
  return isMac ? "⌘K" : "Ctrl K";
}

export function renderQuickSearchTriggerHtml() {
  return `
    <button
      type="button"
      id="quick-search-trigger-btn"
      class="quick-search-trigger"
      aria-label="${escapeHtml(t("quickSearch.triggerAria"))}"
      title="${escapeHtml(t("quickSearch.triggerAria"))}"
    >
      ${SEARCH_ICON_SVG}
      <span class="quick-search-trigger-text">${escapeHtml(t("quickSearch.triggerLabel"))}</span>
      <kbd class="quick-search-kbd">${escapeHtml(getShortcutLabel())}</kbd>
    </button>
  `;
}

function getNavigationItems(user) {
  const items = [
    { title: t("nav.explore"), meta: t("quickSearch.navExploreDesc"), href: "index.html", keywords: "explore event lomba bootcamp workshop" },
    { title: t("nav.calendar"), meta: t("quickSearch.navCalendarDesc"), href: "calendar.html", keywords: "calendar kalender jadwal deadline" },
    { title: t("nav.teams"), meta: t("quickSearch.navTeamsDesc"), href: "teams.html", keywords: "team tim lomba rekan" },
  ];

  if (user?.role === "student") {
    items.push({
      title: t("nav.bookmarks"),
      meta: t("quickSearch.navBookmarksDesc"),
      href: "bookmarks.html",
      keywords: "bookmark tersimpan saved",
    });
  } else if (user?.role === "organizer") {
    items.push({
      title: t("nav.organizer"),
      meta: t("quickSearch.navOrganizerDesc"),
      href: "organizer.html",
      keywords: "organizer dashboard kelola buat event",
    });
  } else if (user?.role === "admin") {
    items.push({
      title: t("nav.admin"),
      meta: t("quickSearch.navAdminDesc"),
      href: "admin.html",
      keywords: "admin moderasi pending approve",
    });
  }

  items.push(
    { title: t("nav.settings"), meta: t("quickSearch.navSettingsDesc"), href: "settings.html", keywords: "settings pengaturan tema bahasa theme language" },
    { title: t("nav.personalization"), meta: t("quickSearch.navPersonalizationDesc"), href: "personalization.html", keywords: "personalization personalisasi aksen warna minat accent" }
  );

  return items;
}

function ensureModalDom() {
  let modal = document.getElementById(MODAL_ID);
  if (modal) {
    return modal;
  }

  modal = document.createElement("div");
  modal.id = MODAL_ID;
  modal.className = "modal-backdrop quick-search-backdrop hidden";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("aria-label", t("quickSearch.modalAria"));
  modal.innerHTML = `
    <div class="modal-dialog quick-search-dialog">
      <div class="quick-search-header">
        ${SEARCH_ICON_SVG}
        <input
          type="search"
          id="quick-search-input"
          class="quick-search-input"
          autocomplete="off"
          placeholder="${escapeHtml(t("quickSearch.inputPlaceholder"))}"
          aria-label="${escapeHtml(t("quickSearch.inputPlaceholder"))}"
        >
        <kbd class="quick-search-kbd">Esc</kbd>
      </div>
      <div id="quick-search-results" class="quick-search-results" role="listbox"></div>
      <div class="quick-search-footer">
        <div class="quick-search-hints">
          <span><kbd class="quick-search-kbd">&uarr;</kbd><kbd class="quick-search-kbd">&darr;</kbd> ${escapeHtml(t("quickSearch.hintNavigate"))}</span>
          <span><kbd class="quick-search-kbd">Enter</kbd> ${escapeHtml(t("quickSearch.hintOpen"))}</span>
          <span><kbd class="quick-search-kbd">Esc</kbd> ${escapeHtml(t("quickSearch.hintClose"))}</span>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  modal.addEventListener("click", (event) => {
    if (event.target === modal) {
      closeQuickSearch();
    }
  });

  const input = modal.querySelector("#quick-search-input");
  const resultsEl = modal.querySelector("#quick-search-results");

  input.addEventListener("input", () => {
    activeResultIndex = 0;
    renderResults(input.value);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (flatResults.length > 0) {
        activeResultIndex = (activeResultIndex + 1) % flatResults.length;
        syncActiveResult();
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (flatResults.length > 0) {
        activeResultIndex = (activeResultIndex - 1 + flatResults.length) % flatResults.length;
        syncActiveResult();
      }
    } else if (event.key === "Enter") {
      if (flatResults.length > 0 && flatResults[activeResultIndex]) {
        event.preventDefault();
        window.location.href = flatResults[activeResultIndex].href;
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeQuickSearch();
    }
  });

  resultsEl.addEventListener("mousemove", (event) => {
    const itemEl = event.target.closest(".quick-search-item[data-qs-index]");
    if (!itemEl) {
      return;
    }
    const idx = Number.parseInt(itemEl.dataset.qsIndex || "", 10);
    if (!Number.isNaN(idx) && idx !== activeResultIndex) {
      activeResultIndex = idx;
      syncActiveResult(false);
    }
  });

  return modal;
}

function refreshModalStaticTexts() {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) {
    return;
  }
  modal.setAttribute("aria-label", t("quickSearch.modalAria"));
  const input = modal.querySelector("#quick-search-input");
  if (input) {
    input.placeholder = t("quickSearch.inputPlaceholder");
    input.setAttribute("aria-label", t("quickSearch.inputPlaceholder"));
  }
  const hintsEl = modal.querySelector(".quick-search-hints");
  if (hintsEl) {
    hintsEl.innerHTML = `
      <span><kbd class="quick-search-kbd">&uarr;</kbd><kbd class="quick-search-kbd">&darr;</kbd> ${escapeHtml(t("quickSearch.hintNavigate"))}</span>
      <span><kbd class="quick-search-kbd">Enter</kbd> ${escapeHtml(t("quickSearch.hintOpen"))}</span>
      <span><kbd class="quick-search-kbd">Esc</kbd> ${escapeHtml(t("quickSearch.hintClose"))}</span>
    `;
  }
}

function syncActiveResult(shouldScroll = true) {
  const resultsEl = document.getElementById("quick-search-results");
  if (!resultsEl) {
    return;
  }
  const items = resultsEl.querySelectorAll(".quick-search-item");
  items.forEach((el, idx) => {
    const isActive = idx === activeResultIndex;
    el.classList.toggle("is-active", isActive);
    el.setAttribute("aria-selected", String(isActive));
    if (isActive && shouldScroll) {
      el.scrollIntoView({ block: "nearest" });
    }
  });
}

function renderResults(rawQuery = "") {
  const resultsEl = document.getElementById("quick-search-results");
  if (!resultsEl) {
    return;
  }

  const query = rawQuery.trim().toLowerCase();
  const navItems = getNavigationItems(currentUserRef).filter((item) => {
    if (!query) {
      return true;
    }
    const haystack = `${item.title} ${item.meta} ${item.keywords}`.toLowerCase();
    return haystack.includes(query);
  });

  const matchedEvents = cacheState.events
    .filter((ev) => {
      if (!query) {
        return true;
      }
      const haystack = `${ev.title || ""} ${ev.organizer_name || ""} ${getCategoryLabel(ev.category)} ${getTypeLabel(ev.type)}`.toLowerCase();
      return haystack.includes(query);
    })
    .slice(0, MAX_ITEMS_PER_GROUP)
    .map((ev) => ({
      title: ev.title,
      meta: `${getCategoryLabel(ev.category)} · ${ev.organizer_name || t("common.defaultOrganizer")}`,
      href: `event-detail.html?id=${encodeURIComponent(ev.id)}`,
      badge: getTypeLabel(ev.type),
    }));

  const matchedTeams = cacheState.teams
    .filter((post) => {
      if (!query) {
        return true;
      }
      const haystack = `${post.competition_name || ""} ${post.roles_needed || ""} ${post.creator_name || ""} ${post.description || ""}`.toLowerCase();
      return haystack.includes(query);
    })
    .slice(0, MAX_ITEMS_PER_GROUP)
    .map((post) => ({
      title: post.competition_name,
      meta: `${post.roles_needed} · ${post.creator_name || t("teams.defaultStudent")}`,
      href: "teams.html",
      badge: getCategoryLabel(post.category),
    }));

  const groups = [];
  if (navItems.length > 0) {
    groups.push({ label: t("quickSearch.groupNav"), items: navItems });
  }
  if (matchedEvents.length > 0) {
    groups.push({ label: t("quickSearch.groupEvents"), items: matchedEvents });
  }
  if (matchedTeams.length > 0) {
    groups.push({ label: t("quickSearch.groupTeams"), items: matchedTeams });
  }

  flatResults = [];
  if (groups.length === 0) {
    const emptyText = cacheState.loading
      ? t("quickSearch.loading")
      : t("quickSearch.empty");
    resultsEl.innerHTML = `<div class="quick-search-empty">${escapeHtml(emptyText)}</div>`;
    return;
  }

  const html = groups
    .map((group) => {
      const itemsHtml = group.items
        .map((item) => {
          const idx = flatResults.length;
          flatResults.push(item);
          const badgeHtml = item.badge
            ? `<span class="badge badge-neutral">${escapeHtml(item.badge)}</span>`
            : "";
          return `
            <a
              class="quick-search-item${idx === activeResultIndex ? " is-active" : ""}"
              href="${item.href}"
              data-qs-index="${idx}"
              role="option"
              aria-selected="${String(idx === activeResultIndex)}"
            >
              <span class="quick-search-item-main">
                <span class="quick-search-item-title">${escapeHtml(item.title)}</span>
                <span class="quick-search-item-meta">${escapeHtml(item.meta)}</span>
              </span>
              ${badgeHtml}
            </a>
          `;
        })
        .join("");
      return `
        <div class="quick-search-group-label">${escapeHtml(group.label)}</div>
        ${itemsHtml}
      `;
    })
    .join("");

  const loadingNote = cacheState.loading
    ? `<div class="quick-search-empty" style="padding: var(--space-2) var(--space-3);">${escapeHtml(t("quickSearch.loading"))}</div>`
    : "";

  resultsEl.innerHTML = `${html}${loadingNote}`;
  if (activeResultIndex >= flatResults.length) {
    activeResultIndex = 0;
  }
  syncActiveResult(false);
}

async function ensureDataCached() {
  if (cacheState.loaded || cacheState.loading) {
    return;
  }
  cacheState.loading = true;
  const input = document.getElementById("quick-search-input");
  renderResults(input ? input.value : "");

  try {
    const [eventsRes, teamsRes] = await Promise.all([
      apiRequest("/api/events?page=1&limit=50").catch(() => ({ items: [] })),
      apiRequest("/api/teams?status=all").catch(() => []),
    ]);
    cacheState.events = Array.isArray(eventsRes?.items) ? eventsRes.items : [];
    cacheState.teams = Array.isArray(teamsRes) ? teamsRes : [];
    cacheState.loaded = true;
  } finally {
    cacheState.loading = false;
    if (isModalOpen) {
      const currentInput = document.getElementById("quick-search-input");
      renderResults(currentInput ? currentInput.value : "");
    }
  }
}

export function openQuickSearch() {
  const modal = ensureModalDom();
  refreshModalStaticTexts();
  lastFocusedElement = document.activeElement;
  isModalOpen = true;
  activeResultIndex = 0;

  const input = modal.querySelector("#quick-search-input");
  input.value = "";
  modal.classList.remove("hidden");
  renderResults("");
  input.focus();

  ensureDataCached();
}

export function closeQuickSearch() {
  const modal = document.getElementById(MODAL_ID);
  if (!modal || !isModalOpen) {
    return;
  }
  isModalOpen = false;
  modal.classList.add("hidden");
  if (lastFocusedElement && typeof lastFocusedElement.focus === "function") {
    lastFocusedElement.focus();
  }
}

export function initQuickSearch(user) {
  currentUserRef = user;

  const triggerBtn = document.getElementById("quick-search-trigger-btn");
  if (triggerBtn) {
    triggerBtn.addEventListener("click", openQuickSearch);
  }

  if (isBoundGlobal) {
    return;
  }
  isBoundGlobal = true;

  document.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (isModalOpen) {
        closeQuickSearch();
      } else {
        openQuickSearch();
      }
    } else if (event.key === "Escape" && isModalOpen) {
      closeQuickSearch();
    }
  });

  window.addEventListener("sinergi:langchange", () => {
    refreshModalStaticTexts();
    if (isModalOpen) {
      const input = document.getElementById("quick-search-input");
      renderResults(input ? input.value : "");
    }
  });
}
