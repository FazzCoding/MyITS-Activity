import { apiRequest } from "./api.js";
import { renderNavbar, requireAuth } from "./auth.js";
import {
  escapeHtml,
  formatDateWIB,
  getAvailabilityLabel,
  getCategoryLabel,
  getTypeLabel,
  isSafeHttpUrl,
} from "./config.js";
import { t } from "./i18n.js";
import { showToast } from "./toast.js";

const alertBox = document.getElementById("bookmarks-alert");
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
  container.innerHTML = `
    <div class="state-box">
      <h3>${escapeHtml(t("bookmarks.loadingTitle"))}</h3>
      <p>${escapeHtml(t("bookmarks.loadingDesc"))}</p>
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

function renderBookmarkCard(item) {
  const categoryLabel = getCategoryLabel(item.event_category);
  const typeLabel = getTypeLabel(item.event_type);
  const availabilityLabel = getAvailabilityLabel(item.availability);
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
        <span class="badge badge-${escapeHtml(item.availability)}">${escapeHtml(availabilityLabel)}</span>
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
    renderError(lastErrorMessage);
    return;
  }
  if (!lastItems) {
    return;
  }
  if (lastItems.length === 0) {
    renderEmpty();
    return;
  }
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
