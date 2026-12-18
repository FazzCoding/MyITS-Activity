import { apiRequest } from "./api.js";
import { getCurrentUser, renderNavbar } from "./auth.js";
import {
  escapeHtml,
  formatShortDateWIB,
  getAvailabilityLabel,
  getCategoryIconSvg,
  getCategoryLabel,
  getDeadlineUrgency,
  getTypeLabel,
} from "./config.js";
import { t } from "./i18n.js";
import { getSavedInterests } from "./theme.js";
import { showToast } from "./toast.js";

const PAGE_LIMIT = 9;
const SEARCH_DEBOUNCE_MS = 300;

const CALENDAR_MINI_SVG = `
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect width="18" height="18" x="3" y="4" rx="2" ry="2"></rect>
    <line x1="16" x2="16" y1="2" y2="6"></line>
    <line x1="8" x2="8" y1="2" y2="6"></line>
    <line x1="3" x2="21" y1="10" y2="10"></line>
  </svg>
`;

const heroHeading = document.getElementById("explore-heading");
const heroSubtitle = document.getElementById("explore-subtitle");
const statPillsContainer = document.getElementById("explore-stat-pills");
const quickCategoryPillsContainer = document.getElementById("quick-category-pills");
const filterForm = document.getElementById("filter-form");

const QUICK_CATEGORIES = [
  { id: "", labelKey: "common.allCategories" },
  { id: "minat_bakat", labelKey: "cat.minat_bakat" },
  { id: "kewirausahaan", labelKey: "cat.kewirausahaan" },
  { id: "manajerial", labelKey: "cat.manajerial" },
  { id: "keilmiahan", labelKey: "cat.keilmiahan" },
];

const ALL_GRID_ICON_SVG = `
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect width="7" height="7" x="3" y="3" rx="1"></rect>
    <rect width="7" height="7" x="14" y="3" rx="1"></rect>
    <rect width="7" height="7" x="14" y="14" rx="1"></rect>
    <rect width="7" height="7" x="3" y="14" rx="1"></rect>
  </svg>
`;
const searchInput = document.getElementById("filter-q");
const categorySelect = document.getElementById("filter-category");
const typeSelect = document.getElementById("filter-type");
const availabilitySelect = document.getElementById("filter-availability");
const sortSelect = document.getElementById("filter-sort");
const myInterestsBtn = document.getElementById("filter-my-interests-btn");
const setupInterestsLink = document.getElementById("setup-interests-link");
const resetBtn = document.getElementById("reset-filter-btn");
const resultsMeta = document.getElementById("results-meta");
const eventsContainer = document.getElementById("events-container");
const paginationContainer = document.getElementById("pagination-container");

const state = {
  q: "",
  category: "",
  type: "",
  availability: "",
  sort: "newest",
  myInterests: false,
  page: 1,
};

let currentUser = null;
let lastResponse = null;
let lastErrorMessage = null;
let searchDebounceTimer = null;
let activeRequestId = 0;

function renderHeroGreeting() {
  if (!heroHeading || !heroSubtitle) {
    return;
  }

  if (currentUser && currentUser.name) {
    // Remove static data-i18n so applyTranslations() cannot overwrite the personalized greeting.
    heroHeading.removeAttribute("data-i18n");
    heroSubtitle.removeAttribute("data-i18n");
    heroHeading.textContent = t("explore.greeting", { name: currentUser.name });
    heroSubtitle.textContent = t("explore.greetingSubtitle");
  } else {
    heroHeading.setAttribute("data-i18n", "explore.heading");
    heroSubtitle.setAttribute("data-i18n", "explore.subtitle");
    heroHeading.textContent = t("explore.heading");
    heroSubtitle.textContent = t("explore.subtitle");
  }
}

function renderQuickCategoryPills() {
  if (!quickCategoryPillsContainer) {
    return;
  }

  const activeCategory = state.myInterests ? null : state.category;
  quickCategoryPillsContainer.innerHTML = QUICK_CATEGORIES.map((cat) => {
    const isActive = activeCategory === cat.id;
    const iconHtml = cat.id ? getCategoryIconSvg(cat.id) : ALL_GRID_ICON_SVG;
    const label = t(cat.labelKey);
    return `
      <button
        type="button"
        class="category-pill${isActive ? " is-active" : ""}"
        data-quick-cat="${cat.id}"
        aria-pressed="${String(isActive)}"
      >
        ${iconHtml}
        <span>${escapeHtml(label)}</span>
      </button>
    `;
  }).join("");
}

function renderHeaderStats(items) {
  if (!statPillsContainer) {
    return;
  }
  const list = Array.isArray(items) ? items : [];
  if (list.length === 0) {
    statPillsContainer.innerHTML = "";
    return;
  }

  const openCount = list.filter((ev) => ev.availability === "open").length;
  const urgentCount = list.filter((ev) => Boolean(getDeadlineUrgency(ev.deadline, ev.availability))).length;

  const openPill = `
    <span class="stat-pill stat-pill--open">
      <span class="stat-pill-dot" aria-hidden="true"></span>
      <span>${escapeHtml(t("explore.statOpen", { count: openCount }))}</span>
    </span>
  `;
  const urgentPill = urgentCount > 0
    ? `
      <span class="stat-pill stat-pill--urgent">
        <span class="stat-pill-dot" aria-hidden="true"></span>
        <span>${escapeHtml(t("explore.statUrgent", { count: urgentCount }))}</span>
      </span>
    `
    : "";

  statPillsContainer.innerHTML = `${openPill}${urgentPill}`;
}

function syncInterestControls() {
  const saved = getSavedInterests();
  if (myInterestsBtn) {
    const isActive = state.myInterests && saved.length > 0;
    if (state.myInterests && saved.length === 0) {
      state.myInterests = false;
    }
    myInterestsBtn.classList.toggle("is-active", isActive);
    myInterestsBtn.setAttribute("aria-pressed", String(isActive));
  }
  if (setupInterestsLink) {
    setupInterestsLink.classList.toggle("hidden", saved.length > 0);
  }
  renderQuickCategoryPills();
}

function readFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  state.q = params.get("q") || "";
  state.category = params.get("category") || "";
  state.type = params.get("type") || "";
  state.availability = params.get("availability") || "";
  state.sort = params.get("sort") === "deadline" ? "deadline" : "newest";
  state.myInterests = params.get("interests") === "1" && getSavedInterests().length > 0;

  if (state.myInterests) {
    state.category = "";
  }

  const parsedPage = Number.parseInt(params.get("page") || "1", 10);
  state.page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;

  searchInput.value = state.q;
  categorySelect.value = state.category;
  typeSelect.value = state.type;
  availabilitySelect.value = state.availability;
  if (sortSelect) {
    sortSelect.value = state.sort;
  }
  syncInterestControls();
}

function syncUrlWithFilters() {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.category && !state.myInterests) params.set("category", state.category);
  if (state.type) params.set("type", state.type);
  if (state.availability) params.set("availability", state.availability);
  if (state.sort === "deadline") params.set("sort", "deadline");
  if (state.myInterests) params.set("interests", "1");
  if (state.page > 1) params.set("page", String(state.page));

  const query = params.toString();
  const nextUrl = query ? `index.html?${query}` : "index.html";
  window.history.replaceState(null, "", nextUrl);
}

function buildApiQuery(page = state.page, limit = PAGE_LIMIT) {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.category && !state.myInterests) params.set("category", state.category);
  if (state.type) params.set("type", state.type);
  if (state.availability) params.set("availability", state.availability);
  params.set("page", String(page));
  params.set("limit", String(limit));
  return `/api/events?${params.toString()}`;
}

async function fetchAllMatchingEvents() {
  const firstPage = await apiRequest(buildApiQuery(1, 50));
  const combined = Array.isArray(firstPage?.items) ? [...firstPage.items] : [];
  const totalPages = Number(firstPage?.total_pages || 1);

  if (totalPages > 1) {
    const requests = [];
    for (let page = 2; page <= totalPages; page += 1) {
      requests.push(apiRequest(buildApiQuery(page, 50)));
    }
    const restPages = await Promise.all(requests);
    for (const pageData of restPages) {
      if (Array.isArray(pageData?.items)) {
        combined.push(...pageData.items);
      }
    }
  }

  return combined;
}

function sortEvents(items, sortMode) {
  const list = [...items];
  if (sortMode === "deadline") {
    list.sort((a, b) => {
      const aOpen = a.availability === "open" ? 0 : 1;
      const bOpen = b.availability === "open" ? 0 : 1;
      if (aOpen !== bOpen) {
        return aOpen - bOpen;
      }
      const aTime = new Date(a.deadline || 0).getTime() || Number.MAX_SAFE_INTEGER;
      const bTime = new Date(b.deadline || 0).getTime() || Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });
    return list;
  }

  list.sort((a, b) => {
    const aTime = new Date(a.created_at || 0).getTime() || 0;
    const bTime = new Date(b.created_at || 0).getTime() || 0;
    return bTime - aTime;
  });
  return list;
}

function renderLoading() {
  resultsMeta.textContent = t("explore.loadingMeta");
  paginationContainer.classList.add("hidden");
  const skeletonCards = Array.from({ length: 6 }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-row">
        <div class="skeleton-group">
          <span class="skeleton skeleton-icon"></span>
          <span class="skeleton skeleton-line skeleton-line--sm" style="width: 84px;"></span>
        </div>
        <div class="skeleton-group">
          <span class="skeleton skeleton-badge"></span>
          <span class="skeleton skeleton-badge" style="width: 56px;"></span>
        </div>
      </div>
      <span class="skeleton skeleton-line skeleton-line--title"></span>
      <span class="skeleton skeleton-line skeleton-line--md"></span>
      <div class="skeleton-footer">
        <span class="skeleton skeleton-line skeleton-line--sm" style="width: 120px;"></span>
      </div>
    </div>
  `).join("");

  eventsContainer.innerHTML = `
    <div aria-busy="true" aria-label="${escapeHtml(t("explore.loadingTitle"))}">
      <span class="sr-only">${escapeHtml(t("explore.loadingTitle"))}</span>
      <div class="event-grid">${skeletonCards}</div>
    </div>
  `;
}

function renderError(message) {
  resultsMeta.textContent = "";
  paginationContainer.classList.add("hidden");
  eventsContainer.innerHTML = `
    <div class="state-box" role="alert">
      <h3>${escapeHtml(t("explore.errorTitle"))}</h3>
      <p>${escapeHtml(message || t("explore.errorFallback"))}</p>
      <button type="button" id="retry-events-btn" class="btn btn-primary">${escapeHtml(t("common.retry"))}</button>
    </div>
  `;
  const retryBtn = document.getElementById("retry-events-btn");
  if (retryBtn) {
    retryBtn.addEventListener("click", loadEvents);
  }
}

function renderEmpty() {
  resultsMeta.textContent = t("explore.emptyMeta");
  paginationContainer.classList.add("hidden");
  eventsContainer.innerHTML = `
    <div class="state-box">
      <h3>${escapeHtml(t("explore.emptyTitle"))}</h3>
      <p>${escapeHtml(t("explore.emptyDesc"))}</p>
      <button type="button" id="empty-reset-btn" class="btn btn-secondary">${escapeHtml(t("common.resetFilter"))}</button>
    </div>
  `;
  const emptyResetBtn = document.getElementById("empty-reset-btn");
  if (emptyResetBtn) {
    emptyResetBtn.addEventListener("click", resetFilters);
  }
}

function renderEventCard(event) {
  const categoryLabel = getCategoryLabel(event.category);
  const categoryIcon = getCategoryIconSvg(event.category);
  const typeLabel = getTypeLabel(event.type);
  const availabilityLabel = getAvailabilityLabel(event.availability);
  const rawOrganizerName = (event.organizer_name || "").trim();
  const organizerLabel = rawOrganizerName || t("common.defaultOrganizer");
  const organizerPrefix = t("detail.organizedBy");
  const organizerHtml = rawOrganizerName
    ? `${escapeHtml(organizerPrefix)} <button type="button" class="organizer-filter-btn" data-filter-organizer="${escapeHtml(rawOrganizerName)}" title="${escapeHtml(t("explore.filterByOrganizerTitle", { name: rawOrganizerName }))}">${escapeHtml(rawOrganizerName)}</button>`
    : escapeHtml(t("common.byOrganizer", { name: organizerLabel }));
  const shortDeadlineText = t("explore.shortDeadline", {
    date: formatShortDateWIB(event.deadline),
  });
  const urgency = getDeadlineUrgency(event.deadline, event.availability);
  const urgencyBadgeHtml = urgency
    ? `<span class="badge ${urgency.isToday ? "badge-urgent-today" : "badge-urgent"}">${escapeHtml(urgency.label)}</span>`
    : "";
  const cleanDescription = String(event.description || "").trim();
  const descriptionHtml = cleanDescription
    ? `<p class="event-card-desc">${escapeHtml(cleanDescription)}</p>`
    : "";

  return `
    <article class="event-card event-card--${escapeHtml(event.category)}">
      <div class="event-card-body">
        <div class="event-card-top">
          <div class="category-identity" title="${escapeHtml(categoryLabel)}">
            <span class="category-icon-box category-icon-box--${escapeHtml(event.category)}">
              ${categoryIcon}
            </span>
            <span class="category-label-text">${escapeHtml(categoryLabel)}</span>
          </div>
          <div class="event-card-badges">
            <span class="badge badge-neutral">${escapeHtml(typeLabel)}</span>
            <span class="badge badge-${escapeHtml(event.availability)}">${escapeHtml(availabilityLabel)}</span>
          </div>
        </div>

        <h2 class="event-card-title">
          <a href="event-detail.html?id=${encodeURIComponent(event.id)}">${escapeHtml(event.title)}</a>
        </h2>
        <p class="event-card-organizer">${organizerHtml}</p>
        ${descriptionHtml}

        <div class="event-card-footer">
          <span class="event-card-deadline">
            ${CALENDAR_MINI_SVG}
            <span>${escapeHtml(shortDeadlineText)}</span>
          </span>
          <div class="event-card-footer-right">
            ${urgencyBadgeHtml}
            <span class="event-card-cta" aria-hidden="true">${escapeHtml(t("explore.viewDetailCta"))} &rarr;</span>
          </div>
        </div>
      </div>
    </article>
  `;
}

function renderPagination(page, totalPages) {
  if (totalPages <= 1) {
    paginationContainer.classList.add("hidden");
    paginationContainer.innerHTML = "";
    return;
  }

  paginationContainer.classList.remove("hidden");
  paginationContainer.innerHTML = `
    <button type="button" class="btn btn-secondary btn-sm" id="prev-page-btn" ${page <= 1 ? "disabled" : ""}>
      ${escapeHtml(t("common.previous"))}
    </button>
    <span class="pagination-info">${escapeHtml(t("common.pageOf", { page, totalPages }))}</span>
    <button type="button" class="btn btn-secondary btn-sm" id="next-page-btn" ${page >= totalPages ? "disabled" : ""}>
      ${escapeHtml(t("common.next"))}
    </button>
  `;

  const prevBtn = document.getElementById("prev-page-btn");
  const nextBtn = document.getElementById("next-page-btn");

  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      if (state.page > 1) {
        state.page -= 1;
        syncUrlWithFilters();
        loadEvents();
      }
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      if (state.page < totalPages) {
        state.page += 1;
        syncUrlWithFilters();
        loadEvents();
      }
    });
  }
}

function renderCurrentView() {
  renderHeroGreeting();
  renderQuickCategoryPills();

  if (lastErrorMessage !== null) {
    renderHeaderStats([]);
    renderError(lastErrorMessage);
    return;
  }
  if (!lastResponse) {
    return;
  }
  if (!lastResponse.items || lastResponse.items.length === 0) {
    renderHeaderStats([]);
    renderEmpty();
    return;
  }

  renderHeaderStats(lastResponse.items);
  resultsMeta.textContent = t("explore.showingMeta", {
    count: lastResponse.items.length,
    total: lastResponse.total,
  });
  eventsContainer.innerHTML = `<div class="event-grid">${lastResponse.items.map(renderEventCard).join("")}</div>`;
  renderPagination(lastResponse.page, lastResponse.total_pages);
}

async function loadEvents() {
  const requestId = ++activeRequestId;
  lastErrorMessage = null;
  renderLoading();
  try {
    const needsClientPipeline = state.myInterests || state.sort === "deadline";
    let response;

    if (needsClientPipeline) {
      let items = await fetchAllMatchingEvents();
      if (requestId !== activeRequestId) {
        return;
      }
      if (state.myInterests) {
        const interestSet = new Set(getSavedInterests());
        items = items.filter((ev) => interestSet.has(ev.category));
      }
      items = sortEvents(items, state.sort);

      const total = items.length;
      const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
      if (state.page > totalPages) {
        state.page = totalPages;
        syncUrlWithFilters();
      }
      const startIndex = (state.page - 1) * PAGE_LIMIT;
      response = {
        items: items.slice(startIndex, startIndex + PAGE_LIMIT),
        total,
        page: state.page,
        total_pages: totalPages,
      };
    } else {
      response = await apiRequest(buildApiQuery());
      if (requestId !== activeRequestId) {
        return;
      }
    }

    lastResponse = response;
    renderCurrentView();
  } catch (error) {
    if (requestId !== activeRequestId) {
      return;
    }
    lastResponse = null;
    lastErrorMessage = error.message || "";
    renderError(lastErrorMessage);
  }
}

function clearSearchDebounce() {
  if (searchDebounceTimer) {
    window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
}

function applyFiltersFromForm() {
  clearSearchDebounce();
  state.q = searchInput.value;
  state.category = categorySelect.value;
  if (state.category) {
    state.myInterests = false;
  }
  state.type = typeSelect.value;
  state.availability = availabilitySelect.value;
  state.sort = sortSelect ? sortSelect.value : "newest";
  state.page = 1;
  syncInterestControls();
  syncUrlWithFilters();
  loadEvents();
}

function toggleMyInterestsFilter() {
  const saved = getSavedInterests();
  if (saved.length === 0) {
    showToast({
      message: t("toast.noInterestsGuide"),
      type: "info",
    });
    return;
  }

  state.myInterests = !state.myInterests;
  if (state.myInterests) {
    state.category = "";
    categorySelect.value = "";
  }
  state.page = 1;
  syncInterestControls();
  syncUrlWithFilters();
  loadEvents();
}

function scheduleSearchFilter() {
  clearSearchDebounce();
  searchDebounceTimer = window.setTimeout(() => {
    searchDebounceTimer = null;
    applyFiltersFromForm();
  }, SEARCH_DEBOUNCE_MS);
}

function resetFilters() {
  clearSearchDebounce();
  searchInput.value = "";
  categorySelect.value = "";
  typeSelect.value = "";
  availabilitySelect.value = "";
  if (sortSelect) {
    sortSelect.value = "newest";
  }
  state.myInterests = false;
  applyFiltersFromForm();
}

async function init() {
  readFiltersFromUrl();

  filterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    applyFiltersFromForm();
  });

  searchInput.addEventListener("input", scheduleSearchFilter);

  [categorySelect, typeSelect, availabilitySelect, sortSelect]
    .filter(Boolean)
    .forEach((select) => {
      select.addEventListener("change", applyFiltersFromForm);
    });

  if (myInterestsBtn) {
    myInterestsBtn.addEventListener("click", toggleMyInterestsFilter);
  }

  if (quickCategoryPillsContainer) {
    quickCategoryPillsContainer.addEventListener("click", (event) => {
      const pill = event.target.closest("button[data-quick-cat]");
      if (!pill) {
        return;
      }
      const nextCat = pill.dataset.quickCat || "";
      state.myInterests = false;
      categorySelect.value = nextCat;
      applyFiltersFromForm();
    });
  }

  eventsContainer.addEventListener("click", (event) => {
    const orgBtn = event.target.closest("button[data-filter-organizer]");
    if (!orgBtn) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const orgName = (orgBtn.dataset.filterOrganizer || "").trim();
    if (!orgName) {
      return;
    }
    searchInput.value = orgName;
    applyFiltersFromForm();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  resetBtn.addEventListener("click", resetFilters);
  window.addEventListener("sinergi:langchange", renderCurrentView);

  currentUser = await getCurrentUser();
  renderNavbar(currentUser, "explore");
  renderHeroGreeting();
  await loadEvents();
}

init();
