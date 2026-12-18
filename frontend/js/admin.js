import { apiRequest } from "./api.js";
import { renderNavbar, requireAuth } from "./auth.js";
import {
  escapeHtml,
  formatDateWIB,
  getCategoryLabel,
  getEventStatusLabel,
  getTypeLabel,
  isSafeHttpUrl,
} from "./config.js";
import { t } from "./i18n.js";
import { showToast } from "./toast.js";

const alertBox = document.getElementById("admin-alert");
const kpiContainer = document.getElementById("admin-kpi-container");
const container = document.getElementById("admin-events-container");
const tabButtons = Array.from(document.querySelectorAll(".tab-btn[data-status]"));

let activeStatus = "pending";
let lastItems = null;
let allEventsForKpi = null;
let lastErrorMessage = null;

function showAlert(type, message) {
  alertBox.className = `alert alert-${type}`;
  alertBox.textContent = message;
}

function hideAlert() {
  alertBox.className = "alert hidden";
  alertBox.textContent = "";
}

function truncateText(text, maxLength = 240) {
  const clean = String(text || "").trim();
  if (clean.length <= maxLength) {
    return clean;
  }
  return `${clean.slice(0, maxLength).trimEnd()}...`;
}

function setActiveTab(nextStatus) {
  activeStatus = nextStatus;
  tabButtons.forEach((btn) => {
    const isSelected = btn.dataset.status === nextStatus;
    btn.classList.toggle("is-active", isSelected);
    btn.setAttribute("aria-selected", String(isSelected));
  });
}

function renderKpiSkeleton() {
  if (!kpiContainer) {
    return;
  }
  kpiContainer.innerHTML = Array.from({ length: 4 }, () => `
    <div class="kpi-card" aria-hidden="true">
      <span class="skeleton skeleton-line skeleton-line--sm" style="width: 68%;"></span>
      <span class="skeleton skeleton-line skeleton-line--lg" style="width: 44px; height: 28px;"></span>
    </div>
  `).join("");
}

function renderKpiCards(allEvents) {
  if (!kpiContainer) {
    return;
  }
  const list = Array.isArray(allEvents) ? allEvents : [];
  const pending = list.filter((ev) => ev.status === "pending").length;
  const published = list.filter((ev) => ev.status === "published").length;
  const rejected = list.filter((ev) => ev.status === "rejected").length;
  const total = list.length;

  const cards = [
    { label: t("admin.kpiPending"), value: pending, tone: "kpi-card--warning" },
    { label: t("admin.kpiPublished"), value: published, tone: "kpi-card--success" },
    { label: t("admin.kpiRejected"), value: rejected, tone: "kpi-card--danger" },
    { label: t("admin.kpiTotal"), value: total, tone: "" },
  ];

  kpiContainer.innerHTML = cards
    .map(
      (card) => `
        <article class="kpi-card ${card.tone}">
          <span class="kpi-label">${escapeHtml(card.label)}</span>
          <strong class="kpi-value">${card.value}</strong>
        </article>
      `
    )
    .join("");
}

function renderLoading() {
  if (!allEventsForKpi) {
    renderKpiSkeleton();
  }
  const skeletonCards = Array.from({ length: 3 }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-row">
        <div class="skeleton-group">
          <span class="skeleton skeleton-badge"></span>
          <span class="skeleton skeleton-badge" style="width: 72px;"></span>
        </div>
        <span class="skeleton skeleton-badge" style="width: 82px;"></span>
      </div>
      <span class="skeleton skeleton-line skeleton-line--title"></span>
      <span class="skeleton skeleton-line skeleton-line--md"></span>
      <span class="skeleton skeleton-line"></span>
      <div class="skeleton-footer">
        <span class="skeleton skeleton-line skeleton-line--sm"></span>
        <div class="skeleton-group">
          <span class="skeleton skeleton-btn" style="width: 88px;"></span>
          <span class="skeleton skeleton-btn" style="width: 80px;"></span>
        </div>
      </div>
    </div>
  `).join("");

  container.innerHTML = `
    <div class="stack-list" aria-busy="true" aria-label="${escapeHtml(t("admin.loadingTitle"))}">
      <span class="sr-only">${escapeHtml(t("admin.loadingTitle"))}</span>
      ${skeletonCards}
    </div>
  `;
}

function renderEmpty() {
  const statusHint = activeStatus === "pending"
    ? t("admin.emptyPending")
    : t("admin.emptyOther");

  container.innerHTML = `
    <div class="state-box">
      <h3>${escapeHtml(t("admin.emptyTitle"))}</h3>
      <p>${escapeHtml(statusHint)}</p>
    </div>
  `;
}

function renderError(message) {
  container.innerHTML = `
    <div class="state-box" role="alert">
      <h3>${escapeHtml(t("admin.errorTitle"))}</h3>
      <p>${escapeHtml(message || t("admin.errorFallback"))}</p>
      <button type="button" id="retry-admin-btn" class="btn btn-primary">${escapeHtml(t("common.retry"))}</button>
    </div>
  `;
  const retryBtn = document.getElementById("retry-admin-btn");
  if (retryBtn) {
    retryBtn.addEventListener("click", loadEvents);
  }
}

function renderModerationCard(ev) {
  const catLabel = getCategoryLabel(ev.category);
  const typeLabel = getTypeLabel(ev.type);
  const statusLabel = getEventStatusLabel(ev.status);
  const quotaText = ev.quota !== null && ev.quota !== undefined
    ? t("common.participants", { count: ev.quota })
    : t("common.notSpecified");

  const regUrlHtml = isSafeHttpUrl(ev.registration_url)
    ? `<a href="${escapeHtml(ev.registration_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(ev.registration_url)}</a>`
    : escapeHtml(ev.registration_url || "-");

  const actionsHtml = ev.status === "pending"
    ? `
      <div class="action-group">
        <button
          type="button"
          class="btn btn-success btn-sm"
          data-mod-action="published"
          data-event-id="${ev.id}"
          data-event-title="${escapeHtml(ev.title)}"
        >
          ${escapeHtml(t("admin.approveBtn"))}
        </button>
        <button
          type="button"
          class="btn btn-danger btn-sm"
          data-mod-action="rejected"
          data-event-id="${ev.id}"
          data-event-title="${escapeHtml(ev.title)}"
        >
          ${escapeHtml(t("admin.rejectBtn"))}
        </button>
      </div>
    `
    : ev.status === "published"
      ? `<a class="btn btn-secondary btn-sm" href="event-detail.html?id=${encodeURIComponent(ev.id)}">${escapeHtml(t("admin.viewPublicBtn"))}</a>`
      : `<span class="text-muted text-sm">${escapeHtml(t("admin.rejectedNote"))}</span>`;

  return `
    <article class="list-card">
      <div class="list-card-header">
        <div>
          <div class="badge-row" style="margin-bottom: var(--space-2);">
            <span class="badge badge-cat-${escapeHtml(ev.category)}">${escapeHtml(catLabel)}</span>
            <span class="badge badge-neutral">${escapeHtml(typeLabel)}</span>
          </div>
          <h2 class="list-card-title">${escapeHtml(ev.title)}</h2>
          <p class="text-muted text-sm" style="margin-bottom: 0;">
            ${escapeHtml(t("admin.organizerLabel"))} <strong>${escapeHtml(ev.organizer_name || "-")}</strong>
          </p>
        </div>
        <span class="badge badge-${escapeHtml(ev.status)}">${escapeHtml(statusLabel)}</span>
      </div>

      <p class="list-card-desc">${escapeHtml(truncateText(ev.description))}</p>

      <p class="text-sm" style="margin: 0 0 var(--space-3); word-break: break-all;">
        ${escapeHtml(t("admin.regLinkLabel"))} ${regUrlHtml}
      </p>

      <div class="list-card-meta">
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("admin.quotaLabel"))}</span>
          <strong>${escapeHtml(quotaText)}</strong>
        </div>
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("detail.deadline"))}</span>
          <strong>${escapeHtml(formatDateWIB(ev.deadline))}</strong>
        </div>
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("admin.submittedAt"))}</span>
          <strong>${escapeHtml(formatDateWIB(ev.created_at))}</strong>
        </div>
      </div>

      <div class="list-card-footer">
        <span class="text-muted text-sm">${escapeHtml(t("admin.eventId", { id: ev.id }))}</span>
        ${actionsHtml}
      </div>
    </article>
  `;
}

function renderCurrentView() {
  if (allEventsForKpi) {
    renderKpiCards(allEventsForKpi);
  }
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
  container.innerHTML = `<div class="stack-list">${lastItems.map(renderModerationCard).join("")}</div>`;
}

async function loadEvents({ refreshKpi = true } = {}) {
  lastErrorMessage = null;
  if (refreshKpi) {
    allEventsForKpi = null;
  }
  renderLoading();
  try {
    if (refreshKpi) {
      const [tabItems, allItems] = await Promise.all([
        apiRequest(`/api/admin/events?status=${encodeURIComponent(activeStatus)}`),
        activeStatus === "all"
          ? Promise.resolve(null)
          : apiRequest("/api/admin/events?status=all"),
      ]);
      lastItems = tabItems;
      allEventsForKpi = activeStatus === "all" ? tabItems : allItems;
    } else {
      lastItems = await apiRequest(`/api/admin/events?status=${encodeURIComponent(activeStatus)}`);
    }
    renderCurrentView();
  } catch (error) {
    lastItems = null;
    if (refreshKpi && kpiContainer) {
      kpiContainer.innerHTML = "";
    }
    lastErrorMessage = error.message || "";
    renderError(lastErrorMessage);
  }
}

async function handleModeration(eventId, title, nextStatus, triggerBtn) {
  const promptText = nextStatus === "published"
    ? t("admin.confirmApprove", { title })
    : t("admin.confirmReject", { title });

  if (!window.confirm(promptText)) {
    return;
  }

  hideAlert();
  const siblingButtons = triggerBtn.parentElement?.querySelectorAll("button") || [];
  siblingButtons.forEach((btn) => {
    btn.disabled = true;
  });

  try {
    await apiRequest(`/api/admin/events/${eventId}/status`, {
      method: "PATCH",
      body: { status: nextStatus },
    });

    const msg = nextStatus === "published"
      ? t("admin.approvedSuccess", { title })
      : t("admin.rejectedSuccess", { title });
    showAlert("success", msg);
    showToast({ message: msg, type: nextStatus === "published" ? "success" : "info" });
    await loadEvents();
  } catch (error) {
    const errMsg = error.message || t("admin.modError");
    showAlert("error", errMsg);
    showToast({ message: errMsg, type: "error" });
    siblingButtons.forEach((btn) => {
      btn.disabled = false;
    });
  }
}

function bindEvents() {
  tabButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextStatus = btn.dataset.status || "pending";
      if (nextStatus === activeStatus) {
        return;
      }
      hideAlert();
      setActiveTab(nextStatus);
      loadEvents({ refreshKpi: false });
    });
  });

  container.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-mod-action]");
    if (!btn) {
      return;
    }
    const eventId = Number.parseInt(btn.dataset.eventId || "", 10);
    const nextStatus = btn.dataset.modAction;
    const title = btn.dataset.eventTitle || `#${eventId}`;
    if (!Number.isNaN(eventId) && (nextStatus === "published" || nextStatus === "rejected")) {
      handleModeration(eventId, title, nextStatus, btn);
    }
  });

  window.addEventListener("sinergi:langchange", renderCurrentView);
}

async function init() {
  const user = await requireAuth(["admin"]);
  if (!user) {
    return;
  }

  renderNavbar(user, "admin");
  bindEvents();
  await loadEvents();
}

init();
