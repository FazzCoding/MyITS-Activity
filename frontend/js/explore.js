import { apiRequest } from "./api.js";
import { getCurrentUser, renderNavbar } from "./auth.js";
import {
  escapeHtml,
  formatShortDateWIB,
  getAvailabilityLabel,
  getCategoryIconSvg,
  getCategoryLabel,
  getTypeLabel,
} from "./config.js";
import { t } from "./i18n.js";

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
const filterForm = document.getElementById("filter-form");
const searchInput = document.getElementById("filter-q");
const categorySelect = document.getElementById("filter-category");
const typeSelect = document.getElementById("filter-type");
const availabilitySelect = document.getElementById("filter-availability");
const resetBtn = document.getElementById("reset-filter-btn");
const resultsMeta = document.getElementById("results-meta");
const eventsContainer = document.getElementById("events-container");
const paginationContainer = document.getElementById("pagination-container");

const state = {
  q: "",
  category: "",
  type: "",
  availability: "",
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

function readFiltersFromUrl() {
  const params = new URLSearchParams(window.location.search);
  state.q = params.get("q") || "";
  state.category = params.get("category") || "";
  state.type = params.get("type") || "";
  state.availability = params.get("availability") || "";

  const parsedPage = Number.parseInt(params.get("page") || "1", 10);
  state.page = Number.isNaN(parsedPage) || parsedPage < 1 ? 1 : parsedPage;

  searchInput.value = state.q;
  categorySelect.value = state.category;
  typeSelect.value = state.type;
  availabilitySelect.value = state.availability;
}

function syncUrlWithFilters() {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.category) params.set("category", state.category);
  if (state.type) params.set("type", state.type);
  if (state.availability) params.set("availability", state.availability);
  if (state.page > 1) params.set("page", String(state.page));

  const query = params.toString();
  const nextUrl = query ? `index.html?${query}` : "index.html";
  window.history.replaceState(null, "", nextUrl);
}

function buildApiQuery() {
  const params = new URLSearchParams();
  if (state.q.trim()) params.set("q", state.q.trim());
  if (state.category) params.set("category", state.category);
  if (state.type) params.set("type", state.type);
  if (state.availability) params.set("availability", state.availability);
  params.set("page", String(state.page));
  params.set("limit", String(PAGE_LIMIT));
  return `/api/events?${params.toString()}`;
}

function renderLoading() {
  resultsMeta.textContent = t("explore.loadingMeta");
  paginationContainer.classList.add("hidden");
  eventsContainer.innerHTML = `
    <div class="state-box">
      <h3>${escapeHtml(t("explore.loadingTitle"))}</h3>
      <p>${escapeHtml(t("explore.loadingDesc"))}</p>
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
  const organizerText = t("common.byOrganizer", {
    name: event.organizer_name || t("common.defaultOrganizer"),
  });
  const shortDeadlineText = t("explore.shortDeadline", {
    date: formatShortDateWIB(event.deadline),
  });

  return `
    <a class="event-card" href="event-detail.html?id=${encodeURIComponent(event.id)}">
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

        <h2 class="event-card-title">${escapeHtml(event.title)}</h2>
        <p class="event-card-organizer">${escapeHtml(organizerText)}</p>

        <div class="event-card-footer">
          ${CALENDAR_MINI_SVG}
          <span>${escapeHtml(shortDeadlineText)}</span>
        </div>
      </div>
    </a>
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

  if (lastErrorMessage !== null) {
    renderError(lastErrorMessage);
    return;
  }
  if (!lastResponse) {
    return;
  }
  if (!lastResponse.items || lastResponse.items.length === 0) {
    renderEmpty();
    return;
  }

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
    const response = await apiRequest(buildApiQuery());
    if (requestId !== activeRequestId) {
      return;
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
  state.type = typeSelect.value;
  state.availability = availabilitySelect.value;
  state.page = 1;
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
  applyFiltersFromForm();
}

async function init() {
  readFiltersFromUrl();

  filterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    applyFiltersFromForm();
  });

  searchInput.addEventListener("input", scheduleSearchFilter);

  [categorySelect, typeSelect, availabilitySelect].forEach((select) => {
    select.addEventListener("change", applyFiltersFromForm);
  });

  resetBtn.addEventListener("click", resetFilters);
  window.addEventListener("sinergi:langchange", renderCurrentView);

  currentUser = await getCurrentUser();
  renderNavbar(currentUser, "explore");
  renderHeroGreeting();
  await loadEvents();
}

init();
