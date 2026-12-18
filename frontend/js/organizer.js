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

const pageAlert = document.getElementById("page-alert");
const kpiContainer = document.getElementById("organizer-kpi-container");
const eventsContainer = document.getElementById("organizer-events-container");
const openCreateBtn = document.getElementById("open-create-modal-btn");

const eventModal = document.getElementById("event-modal");
const eventModalTitle = document.getElementById("event-modal-title");
const createPendingNote = document.getElementById("create-pending-note");
const editPublishedNote = document.getElementById("edit-published-note");
const eventModalAlert = document.getElementById("event-modal-alert");
const eventForm = document.getElementById("event-form");
const saveEventBtn = document.getElementById("save-event-btn");
const closeEventModalBtn = document.getElementById("close-event-modal-btn");
const cancelEventModalBtn = document.getElementById("cancel-event-modal-btn");

let organizerEvents = [];
let editingEventId = null;
let hasLoadedEvents = false;
let lastLoadError = null;

function showBoxAlert(element, type, message) {
  element.className = `alert alert-${type}`;
  element.textContent = message;
}

function hideBoxAlert(element) {
  element.className = "alert hidden";
  element.textContent = "";
}

function toDateTimeLocalValue(isoString) {
  if (!isoString) {
    return "";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const pad = (num) => String(num).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromDateTimeLocalValue(localValue) {
  if (!localValue || !localValue.trim()) {
    return null;
  }
  const parsed = new Date(localValue);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed.toISOString();
}

function syncModalTexts() {
  if (editingEventId === null) {
    eventModalTitle.textContent = t("organizer.modalCreateTitle");
    saveEventBtn.textContent = t("organizer.saveCreate");
  } else {
    eventModalTitle.textContent = t("organizer.modalEditTitle");
    saveEventBtn.textContent = t("organizer.saveEdit");
  }
}

function openCreateModal() {
  editingEventId = null;
  syncModalTexts();
  createPendingNote.classList.remove("hidden");
  editPublishedNote.classList.add("hidden");
  hideBoxAlert(eventModalAlert);
  eventForm.reset();
  eventModal.classList.remove("hidden");
  document.getElementById("ev-title").focus();
}

function openEditModal(eventItem) {
  editingEventId = eventItem.id;
  syncModalTexts();
  createPendingNote.classList.add("hidden");
  editPublishedNote.classList.toggle("hidden", eventItem.status !== "published");
  hideBoxAlert(eventModalAlert);

  eventForm.title.value = eventItem.title || "";
  eventForm.category.value = eventItem.category || "minat_bakat";
  eventForm.type.value = eventItem.type || "lomba";
  eventForm.registration_url.value = eventItem.registration_url || "";
  eventForm.quota.value = eventItem.quota !== null && eventItem.quota !== undefined
    ? String(eventItem.quota)
    : "";
  eventForm.deadline.value = toDateTimeLocalValue(eventItem.deadline);
  eventForm.start_date.value = toDateTimeLocalValue(eventItem.start_date);
  eventForm.end_date.value = toDateTimeLocalValue(eventItem.end_date);
  eventForm.poster_url.value = eventItem.poster_url || "";
  eventForm.description.value = eventItem.description || "";

  eventModal.classList.remove("hidden");
  document.getElementById("ev-title").focus();
}

function closeEventModal() {
  eventModal.classList.add("hidden");
  editingEventId = null;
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

function renderKpiCards(events) {
  if (!kpiContainer) {
    return;
  }
  const list = Array.isArray(events) ? events : [];
  const total = list.length;
  const published = list.filter((ev) => ev.status === "published").length;
  const pending = list.filter((ev) => ev.status === "pending").length;
  const rejected = list.filter((ev) => ev.status === "rejected").length;

  const cards = [
    { label: t("organizer.kpiTotal"), value: total, tone: "" },
    { label: t("organizer.kpiPublished"), value: published, tone: "kpi-card--success" },
    { label: t("organizer.kpiPending"), value: pending, tone: "kpi-card--warning" },
    { label: t("organizer.kpiRejected"), value: rejected, tone: "kpi-card--danger" },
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

function renderEventsTable(events) {
  renderKpiCards(events);
  if (!events || events.length === 0) {
    eventsContainer.innerHTML = `
      <div class="state-box">
        <h3>${escapeHtml(t("organizer.emptyTitle"))}</h3>
        <p>${escapeHtml(t("organizer.emptyDesc"))}</p>
        <button type="button" id="empty-create-btn" class="btn btn-primary">${escapeHtml(t("organizer.createBtn"))}</button>
      </div>
    `;
    const emptyCreateBtn = document.getElementById("empty-create-btn");
    if (emptyCreateBtn) {
      emptyCreateBtn.addEventListener("click", openCreateModal);
    }
    return;
  }

  const rowsHtml = events
    .map((ev) => {
      const catLabel = getCategoryLabel(ev.category);
      const typeLabel = getTypeLabel(ev.type);
      const statusLabel = getEventStatusLabel(ev.status);
      const detailLink = ev.status === "published"
        ? `<a href="event-detail.html?id=${encodeURIComponent(ev.id)}">${escapeHtml(ev.title)}</a>`
        : escapeHtml(ev.title);
      const quotaText = ev.quota !== null && ev.quota !== undefined
        ? t("common.participants", { count: ev.quota })
        : "-";
      const regLinkHtml = isSafeHttpUrl(ev.registration_url)
        ? `<a href="${escapeHtml(ev.registration_url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(t("common.openLink"))}</a>`
        : "-";

      return `
        <tr>
          <td>
            <div class="table-title">${detailLink}</div>
            <div class="badge-row">
              <span class="badge badge-cat-${escapeHtml(ev.category)}">${escapeHtml(catLabel)}</span>
              <span class="badge badge-neutral">${escapeHtml(typeLabel)}</span>
            </div>
          </td>
          <td>
            <span class="badge badge-${escapeHtml(ev.status)}">${escapeHtml(statusLabel)}</span>
          </td>
          <td style="white-space: nowrap;">${escapeHtml(quotaText)}</td>
          <td style="white-space: nowrap;">${escapeHtml(formatDateWIB(ev.deadline))}</td>
          <td style="white-space: nowrap;">${regLinkHtml}</td>
          <td>
            <div class="action-group">
              <button type="button" class="btn btn-secondary btn-sm" data-action="edit" data-id="${ev.id}">
                ${escapeHtml(t("common.edit"))}
              </button>
              <button type="button" class="btn btn-danger-outline btn-sm" data-action="delete" data-id="${ev.id}">
                ${escapeHtml(t("common.delete"))}
              </button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  eventsContainer.innerHTML = `
    <div class="table-wrapper">
      <table class="data-table">
        <thead>
          <tr>
            <th>${escapeHtml(t("organizer.colEvent"))}</th>
            <th>${escapeHtml(t("organizer.colStatus"))}</th>
            <th>${escapeHtml(t("organizer.colQuota"))}</th>
            <th>${escapeHtml(t("organizer.colDeadline"))}</th>
            <th>${escapeHtml(t("organizer.colRegLink"))}</th>
            <th>${escapeHtml(t("organizer.colActions"))}</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderLoadError(message) {
  if (kpiContainer) {
    kpiContainer.innerHTML = "";
  }
  eventsContainer.innerHTML = `
    <div class="state-box" role="alert">
      <h3>${escapeHtml(t("organizer.errorTitle"))}</h3>
      <p>${escapeHtml(message || t("organizer.errorFallback"))}</p>
      <button type="button" id="retry-org-btn" class="btn btn-primary">${escapeHtml(t("common.retry"))}</button>
    </div>
  `;
  const retryBtn = document.getElementById("retry-org-btn");
  if (retryBtn) {
    retryBtn.addEventListener("click", loadEvents);
  }
}

async function loadEvents() {
  hasLoadedEvents = false;
  lastLoadError = null;
  renderKpiSkeleton();
  const skeletonRows = Array.from({ length: 4 }, () => `
    <div class="skeleton-table-row" aria-hidden="true">
      <div style="display: flex; flex-direction: column; gap: 6px;">
        <span class="skeleton skeleton-line" style="width: 78%;"></span>
        <span class="skeleton skeleton-badge" style="width: 96px;"></span>
      </div>
      <span class="skeleton skeleton-badge"></span>
      <span class="skeleton skeleton-line" style="width: 64px;"></span>
      <span class="skeleton skeleton-line" style="width: 92px;"></span>
      <span class="skeleton skeleton-line" style="width: 58px;"></span>
      <div class="skeleton-group">
        <span class="skeleton skeleton-btn" style="width: 64px;"></span>
        <span class="skeleton skeleton-btn" style="width: 64px;"></span>
      </div>
    </div>
  `).join("");

  eventsContainer.innerHTML = `
    <div class="table-wrapper" aria-busy="true" aria-label="${escapeHtml(t("organizer.loadingTitle"))}">
      <span class="sr-only">${escapeHtml(t("organizer.loadingTitle"))}</span>
      ${skeletonRows}
    </div>
  `;

  try {
    organizerEvents = await apiRequest("/api/organizer/events");
    hasLoadedEvents = true;
    renderEventsTable(organizerEvents);
  } catch (error) {
    lastLoadError = error.message || "";
    renderLoadError(lastLoadError);
  }
}

async function handleDeleteEvent(eventItem) {
  const confirmed = window.confirm(t("organizer.confirmDelete", { title: eventItem.title }));
  if (!confirmed) {
    return;
  }

  hideBoxAlert(pageAlert);
  try {
    await apiRequest(`/api/organizer/events/${eventItem.id}`, { method: "DELETE" });
    const msg = t("organizer.deletedSuccess", { title: eventItem.title });
    showBoxAlert(pageAlert, "success", msg);
    showToast({ message: msg, type: "success" });
    await loadEvents();
  } catch (error) {
    const errMsg = error.message || t("organizer.deleteError");
    showBoxAlert(pageAlert, "error", errMsg);
    showToast({ message: errMsg, type: "error" });
  }
}

async function handleEventFormSubmit(submitEvent) {
  submitEvent.preventDefault();
  hideBoxAlert(eventModalAlert);

  const title = eventForm.title.value.trim();
  const category = eventForm.category.value;
  const type = eventForm.type.value;
  const registrationUrl = eventForm.registration_url.value.trim();
  const rawQuota = eventForm.quota.value.trim();
  const quota = rawQuota === "" ? null : Number.parseInt(rawQuota, 10);
  const deadline = fromDateTimeLocalValue(eventForm.deadline.value);
  const startDate = fromDateTimeLocalValue(eventForm.start_date.value);
  const endDate = fromDateTimeLocalValue(eventForm.end_date.value);
  const posterUrl = eventForm.poster_url.value.trim();
  const description = eventForm.description.value.trim();

  if (title.length < 3) {
    showBoxAlert(eventModalAlert, "error", t("organizer.errTitleMin"));
    return;
  }
  if (!isSafeHttpUrl(registrationUrl)) {
    showBoxAlert(eventModalAlert, "error", t("organizer.errRegUrl"));
    return;
  }
  if (quota !== null && (Number.isNaN(quota) || quota < 1)) {
    showBoxAlert(eventModalAlert, "error", t("organizer.errQuota"));
    return;
  }
  if (!deadline) {
    showBoxAlert(eventModalAlert, "error", t("organizer.errDeadline"));
    return;
  }
  if (posterUrl && !isSafeHttpUrl(posterUrl)) {
    showBoxAlert(eventModalAlert, "error", t("organizer.errPosterUrl"));
    return;
  }
  if (description.length < 10) {
    showBoxAlert(eventModalAlert, "error", t("organizer.errDescMin"));
    return;
  }

  const payload = {
    title,
    category,
    type,
    description,
    registration_url: registrationUrl,
    poster_url: posterUrl || null,
    quota,
    deadline,
    start_date: startDate,
    end_date: endDate,
  };

  saveEventBtn.disabled = true;
  saveEventBtn.textContent = t("common.saving");

  try {
    if (editingEventId === null) {
      await apiRequest("/api/organizer/events", {
        method: "POST",
        body: payload,
      });
      const msg = t("organizer.createdSuccess");
      showBoxAlert(pageAlert, "success", msg);
      showToast({ message: msg, type: "success" });
    } else {
      await apiRequest(`/api/organizer/events/${editingEventId}`, {
        method: "PUT",
        body: payload,
      });
      const msg = t("organizer.updatedSuccess");
      showBoxAlert(pageAlert, "success", msg);
      showToast({ message: msg, type: "success" });
    }

    closeEventModal();
    await loadEvents();
  } catch (error) {
    showBoxAlert(eventModalAlert, "error", error.message || t("organizer.saveError"));
  } finally {
    saveEventBtn.disabled = false;
    syncModalTexts();
  }
}

function bindEvents() {
  openCreateBtn.addEventListener("click", openCreateModal);
  closeEventModalBtn.addEventListener("click", closeEventModal);
  cancelEventModalBtn.addEventListener("click", closeEventModal);

  eventForm.addEventListener("submit", handleEventFormSubmit);

  eventModal.addEventListener("click", (event) => {
    if (event.target === eventModal) {
      closeEventModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !eventModal.classList.contains("hidden")) {
      closeEventModal();
    }
  });

  eventsContainer.addEventListener("click", (event) => {
    const btn = event.target.closest("button[data-action]");
    if (!btn) {
      return;
    }
    const eventId = Number.parseInt(btn.dataset.id || "", 10);
    const eventItem = organizerEvents.find((item) => item.id === eventId);
    if (!eventItem) {
      return;
    }

    const action = btn.dataset.action;
    if (action === "edit") {
      openEditModal(eventItem);
    } else if (action === "delete") {
      handleDeleteEvent(eventItem);
    }
  });

  window.addEventListener("sinergi:langchange", () => {
    syncModalTexts();
    if (hasLoadedEvents) {
      renderEventsTable(organizerEvents);
    } else if (lastLoadError !== null) {
      renderLoadError(lastLoadError);
    }
  });
}

async function init() {
  const user = await requireAuth(["organizer"]);
  if (!user) {
    return;
  }

  renderNavbar(user, "organizer");
  bindEvents();
  await loadEvents();
}

init();
