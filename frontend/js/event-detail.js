import { apiRequest } from "./api.js";
import { getCurrentUser, renderNavbar } from "./auth.js";
import {
  copyTextToClipboard,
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

const detailContainer = document.getElementById("event-detail-container");

let currentUser = null;
let currentEvent = null;
let isBookmarked = false;
let lastErrorState = null;

function getEventIdFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const rawId = params.get("id");
  const parsed = Number.parseInt(rawId || "", 10);
  if (!rawId || Number.isNaN(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

function renderStateBox(titleKey, message, showRetry = false) {
  detailContainer.innerHTML = `
    <div class="state-box" role="alert">
      <h2>${escapeHtml(t(titleKey))}</h2>
      <p>${escapeHtml(message)}</p>
      <div class="badge-row" style="justify-content: center;">
        <a class="btn btn-secondary" href="index.html">${escapeHtml(t("common.backToExplore"))}</a>
        ${showRetry ? `<button type="button" id="retry-detail-btn" class="btn btn-primary">${escapeHtml(t("common.retry"))}</button>` : ""}
      </div>
    </div>
  `;

  if (showRetry) {
    const retryBtn = document.getElementById("retry-detail-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", loadPage);
    }
  }
}

function buildActionPanel(event, user) {
  const hasSafeRegUrl = isSafeHttpUrl(event.registration_url);

  const registrationBlock = event.availability === "open" && hasSafeRegUrl
    ? `
      <h3>${escapeHtml(t("detail.regHeading"))}</h3>
      <p class="text-muted text-sm">
        ${escapeHtml(t("detail.regExternalNote"))}
      </p>
      <a
        class="btn btn-primary btn-block"
        href="${escapeHtml(event.registration_url)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        ${escapeHtml(t("common.registerExternalBtn"))}
      </a>
    `
    : `
      <h3>${escapeHtml(t("detail.closedHeading"))}</h3>
      <div class="alert alert-warning" style="margin-bottom: 0;">
        ${escapeHtml(t("detail.closedNote"))}
      </div>
    `;

  const bookmarkBlock = user && user.role === "student"
    ? `
      <div class="auth-footer" style="text-align: left;">
        <div id="bookmark-alert" class="alert hidden" role="alert"></div>
        <button
          type="button"
          id="bookmark-toggle-btn"
          class="btn ${isBookmarked ? "btn-danger-outline" : "btn-secondary"} btn-block"
        >
          ${escapeHtml(isBookmarked ? t("detail.savedRemove") : t("detail.saveEvent"))}
        </button>
        ${isBookmarked ? `<p class="form-hint" style="margin-top: var(--space-2);"><a href="bookmarks.html">${escapeHtml(t("detail.viewSavedLink"))}</a></p>` : ""}
      </div>
    `
    : "";

  const shareBlock = `
    <div class="detail-secondary-actions">
      <button type="button" id="copy-event-link-btn" class="btn btn-secondary btn-block">
        ${escapeHtml(t("common.copyLink"))}
      </button>
    </div>
  `;

  return `${registrationBlock}${shareBlock}${bookmarkBlock}`;
}

function renderEventDetail(event, user) {
  document.title = `${event.title} — myITS Activity`;

  const categoryLabel = getCategoryLabel(event.category);
  const typeLabel = getTypeLabel(event.type);
  const availabilityLabel = getAvailabilityLabel(event.availability);
  const urgency = getDeadlineUrgency(event.deadline, event.availability);
  const urgencyBadgeHtml = urgency
    ? `<span class="badge ${urgency.isToday ? "badge-urgent-today" : "badge-urgent"}">${escapeHtml(urgency.label)}</span>`
    : "";

  const posterHtml = isSafeHttpUrl(event.poster_url)
    ? `
      <div class="poster-frame" id="poster-frame">
        <img id="event-poster-img" src="${escapeHtml(event.poster_url)}" alt="Poster ${escapeHtml(event.title)}">
      </div>
    `
    : "";

  const quotaHtml = event.quota !== null && event.quota !== undefined
    ? `
      <p class="text-sm" style="margin-bottom: var(--space-4);">
        ${escapeHtml(t("detail.estimatedCapacity"))} <strong>${escapeHtml(t("common.participants", { count: event.quota }))}</strong>
      </p>
    `
    : "";

  detailContainer.innerHTML = `
    <div class="detail-layout">
      <article class="surface-card">
        <div class="badge-row" style="margin-bottom: var(--space-3);">
          <span class="badge badge-cat-${escapeHtml(event.category)}">${escapeHtml(categoryLabel)}</span>
          <span class="badge badge-neutral">${escapeHtml(typeLabel)}</span>
          <span class="badge badge-${escapeHtml(event.availability)}">${escapeHtml(availabilityLabel)}</span>
          ${urgencyBadgeHtml}
        </div>

        <h1>${escapeHtml(event.title)}</h1>
        <p class="text-muted text-sm" style="margin-bottom: var(--space-4);">
          ${escapeHtml(t("detail.organizedBy"))}
          ${
            event.organizer_name
              ? `<a class="organizer-filter-link" href="index.html?q=${encodeURIComponent(event.organizer_name)}" title="${escapeHtml(t("explore.filterByOrganizerTitle", { name: event.organizer_name }))}">${escapeHtml(event.organizer_name)}</a>`
              : `<strong>${escapeHtml(t("common.defaultOrganizer"))}</strong>`
          }
        </p>

        ${posterHtml}
        ${quotaHtml}

        <section class="schedule-list" aria-label="${escapeHtml(t("detail.scheduleAria"))}">
          <div>
            <span class="schedule-item-label">${escapeHtml(t("detail.deadline"))}</span>
            <span class="schedule-item-value">${escapeHtml(formatDateWIB(event.deadline))}</span>
          </div>
          <div>
            <span class="schedule-item-label">${escapeHtml(t("detail.startDate"))}</span>
            <span class="schedule-item-value">${escapeHtml(formatDateWIB(event.start_date))}</span>
          </div>
          <div>
            <span class="schedule-item-label">${escapeHtml(t("detail.endDate"))}</span>
            <span class="schedule-item-value">${escapeHtml(formatDateWIB(event.end_date))}</span>
          </div>
        </section>

        <h2>${escapeHtml(t("detail.descriptionHeading"))}</h2>
        <p class="detail-description">${escapeHtml(event.description)}</p>
      </article>

      <aside class="surface-card register-card" aria-label="${escapeHtml(t("detail.actionAria"))}">
        ${buildActionPanel(event, user)}
      </aside>
    </div>
  `;

  const posterImg = document.getElementById("event-poster-img");
  const posterFrame = document.getElementById("poster-frame");
  if (posterImg && posterFrame) {
    posterImg.addEventListener("error", () => {
      posterFrame.remove();
    });
  }

  bindBookmarkButton(event.id);
  bindCopyLinkButton(event);
}

function bindCopyLinkButton(event) {
  const copyBtn = document.getElementById("copy-event-link-btn");
  if (!copyBtn) {
    return;
  }

  copyBtn.addEventListener("click", async () => {
    const summary = `${event.title} — myITS Activity\n${window.location.href}`;
    try {
      await copyTextToClipboard(summary);
      showToast({ message: t("toast.linkCopied"), type: "success" });
    } catch {
      showToast({ message: t("toast.copyFailed"), type: "error" });
    }
  });
}

function bindBookmarkButton(eventId) {
  const toggleBtn = document.getElementById("bookmark-toggle-btn");
  if (!toggleBtn) {
    return;
  }

  const alertBox = document.getElementById("bookmark-alert");
  toggleBtn.addEventListener("click", async () => {
    alertBox.className = "alert hidden";
    toggleBtn.disabled = true;
    toggleBtn.textContent = isBookmarked ? t("common.deleting") : t("common.saving");

    try {
      if (isBookmarked) {
        await apiRequest(`/api/events/${eventId}/bookmark`, { method: "DELETE" });
        isBookmarked = false;
        showToast({ message: t("toast.bookmarkRemoved"), type: "info" });
      } else {
        await apiRequest(`/api/events/${eventId}/bookmark`, { method: "POST" });
        isBookmarked = true;
        showToast({ message: t("toast.bookmarkSaved"), type: "success" });
      }
      renderEventDetail(currentEvent, currentUser);
    } catch (error) {
      const errMsg = error.message || t("detail.bookmarkError");
      alertBox.className = "alert alert-error";
      alertBox.textContent = errMsg;
      showToast({ message: errMsg, type: "error" });
      toggleBtn.disabled = false;
      toggleBtn.textContent = isBookmarked ? t("detail.savedRemove") : t("detail.saveEvent");
    }
  });
}

function rerenderOnLangChange() {
  if (currentEvent) {
    renderEventDetail(currentEvent, currentUser);
  } else if (lastErrorState) {
    renderStateBox(
      lastErrorState.titleKey,
      lastErrorState.message || t(lastErrorState.fallbackKey),
      lastErrorState.showRetry
    );
  }
}

async function loadPage() {
  lastErrorState = null;
  const eventId = getEventIdFromUrl();
  if (!eventId) {
    currentUser = await getCurrentUser();
    renderNavbar(currentUser, "explore");
    lastErrorState = {
      titleKey: "detail.invalidIdTitle",
      message: "",
      fallbackKey: "detail.invalidIdDesc",
      showRetry: false,
    };
    renderStateBox("detail.invalidIdTitle", t("detail.invalidIdDesc"));
    return;
  }

  detailContainer.innerHTML = `
    <div class="detail-layout" aria-busy="true" aria-label="${escapeHtml(t("detail.loadingTitle"))}">
      <span class="sr-only">${escapeHtml(t("detail.loadingTitle"))}</span>
      <article class="surface-card skeleton-card" aria-hidden="true">
        <div class="skeleton-group">
          <span class="skeleton skeleton-badge"></span>
          <span class="skeleton skeleton-badge" style="width: 64px;"></span>
          <span class="skeleton skeleton-badge" style="width: 58px;"></span>
        </div>
        <span class="skeleton skeleton-line skeleton-line--lg"></span>
        <span class="skeleton skeleton-line skeleton-line--md" style="width: 38%;"></span>
        <span class="skeleton skeleton-poster"></span>
        <span class="skeleton skeleton-line"></span>
        <span class="skeleton skeleton-line"></span>
        <span class="skeleton skeleton-line" style="width: 82%;"></span>
      </article>
      <aside class="surface-card skeleton-card" aria-hidden="true">
        <span class="skeleton skeleton-line skeleton-line--title" style="width: 64%;"></span>
        <span class="skeleton skeleton-line"></span>
        <span class="skeleton skeleton-line skeleton-line--md"></span>
        <span class="skeleton skeleton-btn" style="width: 100%; height: 42px;"></span>
      </aside>
    </div>
  `;

  const [user, eventResult] = await Promise.all([
    getCurrentUser(),
    apiRequest(`/api/events/${eventId}`).catch((err) => ({ __error: err })),
  ]);

  currentUser = user;
  renderNavbar(currentUser, "explore");

  if (eventResult && eventResult.__error) {
    const err = eventResult.__error;
    const isNotFound = err.status === 404;
    const titleKey = isNotFound ? "detail.notFoundTitle" : "detail.errorTitle";
    lastErrorState = {
      titleKey,
      message: err.message || "",
      fallbackKey: "detail.errorFallback",
      showRetry: !isNotFound,
    };
    renderStateBox(titleKey, err.message || t("detail.errorFallback"), !isNotFound);
    return;
  }

  currentEvent = eventResult;
  isBookmarked = false;

  if (currentUser && currentUser.role === "student") {
    try {
      const myBookmarks = await apiRequest("/api/bookmarks/me");
      isBookmarked = Array.isArray(myBookmarks)
        && myBookmarks.some((bm) => bm.event_id === currentEvent.id);
    } catch {
      isBookmarked = false;
    }
  }

  renderEventDetail(currentEvent, currentUser);
}

window.addEventListener("sinergi:langchange", rerenderOnLangChange);
loadPage();
