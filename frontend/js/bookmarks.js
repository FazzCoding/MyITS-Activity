import { apiRequest } from "./api.js";
import { renderNavbar, requireAuth } from "./auth.js";
import {
  escapeHtml,
  formatDateWIB,
  getAvailabilityLabel,
  getCategoryLabel,
  getDeadlineUrgency,
  getTypeLabel,
  isSafeHttpUrl,
} from "./config.js";
import { t } from "./i18n.js";
import { showToast } from "./toast.js";

const alertBox = document.getElementById("bookmarks-alert");
const urgentBanner = document.getElementById("bookmarks-urgent-banner");
const container = document.getElementById("bookmarks-container");

let lastItems = null;
let lastErrorMessage = null;

function showAlert(type, message) {
  alertBox.className = `alert alert-${type}`;
  alertBox.textContent = message;
}

function hideAlert() {
  alertBox.className = "alert hidden";
  alertBox.textContent = "";
}

function renderLoading() {
  if (urgentBanner) {
    urgentBanner.className = "hidden";
    urgentBanner.innerHTML = "";
  }
  const skeletonCards = Array.from({ length: 3 }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-row">
        <div class="skeleton-group">
          <span class="skeleton skeleton-badge"></span>
          <span class="skeleton skeleton-badge" style="width: 72px;"></span>
        </div>
        <span class="skeleton skeleton-badge" style="width: 64px;"></span>
      </div>
      <span class="skeleton skeleton-line skeleton-line--title"></span>
      <span class="skeleton skeleton-line skeleton-line--md"></span>
      <div class="skeleton-footer">
        <span class="skeleton skeleton-line skeleton-line--sm"></span>
        <div class="skeleton-group">
          <span class="skeleton skeleton-btn"></span>
          <span class="skeleton skeleton-btn" style="width: 84px;"></span>
        </div>
      </div>
    </div>
  `).join("");

  container.innerHTML = `
    <div class="stack-list" aria-busy="true" aria-label="${escapeHtml(t("bookmarks.loadingTitle"))}">
      <span class="sr-only">${escapeHtml(t("bookmarks.loadingTitle"))}</span>
      ${skeletonCards}
    </div>
  `;
}

function renderError(message) {
  container.innerHTML = `
    <div class="state-box" role="alert">
      <h3>${escapeHtml(t("bookmarks.errorTitle"))}</h3>
      <p>${escapeHtml(message || t("bookmarks.errorFallback"))}</p>
      <button type="button" id="retry-bookmarks-btn" class="btn btn-primary">${escapeHtml(t("common.retry"))}</button>
    </div>
  `;
  const retryBtn = document.getElementById("retry-bookmarks-btn");
  if (retryBtn) {
    retryBtn.addEventListener("click", loadBookmarks);
  }
}

function renderEmpty() {
  container.innerHTML = `
    <div class="state-box">
      <h3>${escapeHtml(t("bookmarks.emptyTitle"))}</h3>
      <p>${escapeHtml(t("bookmarks.emptyDesc"))}</p>
      <a class="btn btn-primary" href="index.html">${escapeHtml(t("bookmarks.emptyCta"))}</a>
    </div>
  `;
}

function renderUrgentBanner(items) {
  if (!urgentBanner) {
    return;
  }

  const urgentItems = items
    .map((item) => ({
      item,
      urgency: getDeadlineUrgency(item.event_deadline, item.availability),
    }))
    .filter((entry) => Boolean(entry.urgency))
    .sort((a, b) => a.urgency.daysLeft - b.urgency.daysLeft);

  if (urgentItems.length === 0) {
    urgentBanner.className = "hidden";
    urgentBanner.innerHTML = "";
    return;
  }

  const previewTitles = urgentItems
    .slice(0, 2)
    .map((entry) => `${entry.item.event_title} (${entry.urgency.label})`)
    .join(", ");
  const extraCount = urgentItems.length > 2
    ? ` ${t("bookmarks.urgentMore", { count: urgentItems.length - 2 })}`
    : "";

  urgentBanner.className = "urgent-banner";
  urgentBanner.innerHTML = `
    <div class="urgent-banner-main">
      <svg class="urgent-banner-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="10"></circle>
        <polyline points="12 6 12 12 16 14"></polyline>
      </svg>
      <div>
        <div class="urgent-banner-title">${escapeHtml(t("bookmarks.urgentTitle", { count: urgentItems.length }))}</div>
        <p class="urgent-banner-desc">${escapeHtml(previewTitles)}${escapeHtml(extraCount)}</p>
      </div>
    </div>
  `;
}

function renderBookmarkCard(item) {
  const categoryLabel = getCategoryLabel(item.event_category);
  const typeLabel = getTypeLabel(item.event_type);
  const availabilityLabel = getAvailabilityLabel(item.availability);
  const urgency = getDeadlineUrgency(item.event_deadline, item.availability);
  const urgencyBadgeHtml = urgency
    ? `<span class="badge ${urgency.isToday ? "badge-urgent-today" : "badge-urgent"}">${escapeHtml(urgency.label)}</span>`
    : "";
  const organizerText = t("common.byOrganizer", {
    name: item.organizer_name || t("common.defaultOrganizer"),
  });

  const registerBtnHtml = item.availability === "open" && isSafeHttpUrl(item.registration_url)
    ? `
      <a
        class="btn btn-primary btn-sm"
        href="${escapeHtml(item.registration_url)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        ${escapeHtml(t("common.registerExternalBtn"))}
      </a>
    `
    : "";

  const quotaMeta = item.quota !== null && item.quota !== undefined
    ? t("common.participants", { count: item.quota })
    : t("common.notSpecified");

  return `
    <article class="list-card">
      <div class="list-card-header">
        <div>
          <div class="badge-row" style="margin-bottom: var(--space-2);">
            <span class="badge badge-cat-${escapeHtml(item.event_category)}">${escapeHtml(categoryLabel)}</span>
            <span class="badge badge-neutral">${escapeHtml(typeLabel)}</span>
          </div>
          <h2 class="list-card-title">
            <a href="event-detail.html?id=${encodeURIComponent(item.event_id)}">
              ${escapeHtml(item.event_title)}
            </a>
          </h2>
          <p class="text-muted text-sm" style="margin-bottom: 0;">
            ${escapeHtml(organizerText)}
          </p>
        </div>
        <div class="badge-row">
          ${urgencyBadgeHtml}
          <span class="badge badge-${escapeHtml(item.availability)}">${escapeHtml(availabilityLabel)}</span>
        </div>
      </div>

      <div class="list-card-meta">
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("bookmarks.deadline"))}</span>
          <strong>${escapeHtml(formatDateWIB(item.event_deadline))}</strong>
        </div>
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("bookmarks.startDate"))}</span>
          <strong>${escapeHtml(formatDateWIB(item.event_start_date))}</strong>
        </div>
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("bookmarks.quota"))}</span>
          <strong>${escapeHtml(quotaMeta)}</strong>
        </div>
      </div>

      <div class="list-card-footer">
        <span class="text-muted text-sm">${escapeHtml(t("bookmarks.savedAt", { date: formatDateWIB(item.bookmarked_at) }))}</span>
        <div class="action-group">
          ${registerBtnHtml}
          <a class="btn btn-secondary btn-sm" href="event-detail.html?id=${encodeURIComponent(item.event_id)}">
            ${escapeHtml(t("common.viewDetail"))}
          </a>
          <button
            type="button"
            class="btn btn-danger-outline btn-sm"
            data-remove-event-id="${item.event_id}"
            data-event-title="${escapeHtml(item.event_title)}"
          >
            ${escapeHtml(t("bookmarks.removeBtn"))}
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderCurrentView() {
  if (lastErrorMessage !== null) {
    if (urgentBanner) {
      urgentBanner.className = "hidden";
      urgentBanner.innerHTML = "";
    }
    renderError(lastErrorMessage);
    return;
  }
  if (!lastItems) {
    return;
  }
  if (lastItems.length === 0) {
    if (urgentBanner) {
      urgentBanner.className = "hidden";
      urgentBanner.innerHTML = "";
    }
    renderEmpty();
    return;
  }
  renderUrgentBanner(lastItems);
  container.innerHTML = `<div class="stack-list">${lastItems.map(renderBookmarkCard).join("")}</div>`;
}

async function loadBookmarks() {
  lastErrorMessage = null;
  renderLoading();
  try {
    lastItems = await apiRequest("/api/bookmarks/me");
    renderCurrentView();
  } catch (error) {
    lastItems = null;
    lastErrorMessage = error.message || "";
    renderError(lastErrorMessage);
  }
}

async function handleRemoveBookmark(eventId, title, triggerBtn) {
  hideAlert();
  triggerBtn.disabled = true;
  triggerBtn.textContent = t("common.deleting");

  try {
    await apiRequest(`/api/events/${eventId}/bookmark`, { method: "DELETE" });
    const msg = t("bookmarks.removedSuccess", { title });
    showAlert("success", msg);
    showToast({ message: msg, type: "success" });
    await loadBookmarks();
  } catch (error) {
    const errMsg = error.message || t("bookmarks.removeError");
    showAlert("error", errMsg);
    showToast({ message: errMsg, type: "error" });
    triggerBtn.disabled = false;
    triggerBtn.textContent = t("bookmarks.removeBtn");
  }
}

async function init() {
  const user = await requireAuth(["student"]);
  if (!user) {
    return;
  }

  renderNavbar(user, "bookmarks");
  window.addEventListener("sinergi:langchange", renderCurrentView);

  container.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-remove-event-id]");
    if (!btn) {
      return;
    }
    const eventId = Number.parseInt(btn.dataset.removeEventId || "", 10);
    const title = btn.dataset.eventTitle || `#${eventId}`;
    if (!Number.isNaN(eventId)) {
      handleRemoveBookmark(eventId, title, btn);
    }
  });

  await loadBookmarks();
}

init();
