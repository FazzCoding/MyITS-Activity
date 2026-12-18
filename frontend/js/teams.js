import { apiRequest } from "./api.js";
import { getCurrentUser, renderNavbar } from "./auth.js";
import {
  copyTextToClipboard,
  escapeHtml,
  formatDateWIB,
  getCategoryLabel,
  getTeamStatusLabel,
  isSafeHttpUrl,
} from "./config.js";
import { t } from "./i18n.js";
import { showToast } from "./toast.js";

const SEARCH_DEBOUNCE_MS = 300;

const headerActionContainer = document.getElementById("teams-header-action");
const pageAlert = document.getElementById("teams-alert");
const filterForm = document.getElementById("team-filter-form");
const searchInput = document.getElementById("team-filter-q");
const categorySelect = document.getElementById("team-filter-category");
const statusSelect = document.getElementById("team-filter-status");
const resetBtn = document.getElementById("team-reset-btn");
const teamsMeta = document.getElementById("teams-meta");
const teamsContainer = document.getElementById("teams-container");

const teamModal = document.getElementById("team-modal");
const teamModalAlert = document.getElementById("team-modal-alert");
const teamForm = document.getElementById("team-form");
const eventSelect = document.getElementById("team-event-select");
const competitionInput = document.getElementById("team-competition-name");
const categoryInput = document.getElementById("team-category");
const saveTeamBtn = document.getElementById("save-team-btn");
const closeTeamModalBtn = document.getElementById("close-team-modal-btn");
const cancelTeamModalBtn = document.getElementById("cancel-team-modal-btn");

let currentUser = null;
let publishedEvents = [];
let lastItems = null;
let lastErrorMessage = null;
let searchDebounceTimer = null;
let activeRequestId = 0;

const filterState = {
  q: "",
  category: "",
  status: "open",
};

function showBoxAlert(element, type, message) {
  element.className = `alert alert-${type}`;
  element.textContent = message;
}

function hideBoxAlert(element) {
  element.className = "alert hidden";
  element.textContent = "";
}

function renderHeaderAction() {
  if (currentUser && currentUser.role === "student") {
    headerActionContainer.innerHTML = `
      <button type="button" id="open-team-modal-btn" class="btn btn-primary">
        ${escapeHtml(t("teams.createBtn"))}
      </button>
    `;
    const openBtn = document.getElementById("open-team-modal-btn");
    if (openBtn) {
      openBtn.addEventListener("click", openTeamModal);
    }
    return;
  }

  if (!currentUser) {
    headerActionContainer.innerHTML = `
      <a class="btn btn-secondary" href="login.html?next=teams.html">
        ${escapeHtml(t("teams.loginToPost"))}
      </a>
    `;
    return;
  }

  headerActionContainer.innerHTML = "";
}

function renderEventDropdownOptions() {
  const currentValue = eventSelect.value;
  const optionsHtml = [
    `<option value="">${escapeHtml(t("teams.linkEventExternal"))}</option>`,
    ...publishedEvents.map(
      (ev) => `<option value="${ev.id}">${escapeHtml(ev.title)}</option>`
    ),
  ].join("");
  eventSelect.innerHTML = optionsHtml;
  eventSelect.value = currentValue;
}

function buildApiQuery() {
  const params = new URLSearchParams();
  if (filterState.q.trim()) params.set("q", filterState.q.trim());
  if (filterState.category) params.set("category", filterState.category);
  params.set("status", filterState.status || "open");
  return `/api/teams?${params.toString()}`;
}

function renderLoading() {
  teamsMeta.textContent = t("teams.loadingMeta");
  const skeletonCards = Array.from({ length: 3 }, () => `
    <div class="skeleton-card" aria-hidden="true">
      <div class="skeleton-row">
        <div class="skeleton-group">
          <span class="skeleton skeleton-badge"></span>
          <span class="skeleton skeleton-badge" style="width: 96px;"></span>
        </div>
        <span class="skeleton skeleton-badge" style="width: 76px;"></span>
      </div>
      <span class="skeleton skeleton-line skeleton-line--title"></span>
      <span class="skeleton skeleton-line skeleton-line--md"></span>
      <span class="skeleton skeleton-line"></span>
      <div class="skeleton-footer">
        <span class="skeleton skeleton-line skeleton-line--sm"></span>
        <span class="skeleton skeleton-btn"></span>
      </div>
    </div>
  `).join("");

  teamsContainer.innerHTML = `
    <div class="stack-list" aria-busy="true" aria-label="${escapeHtml(t("teams.loadingTitle"))}">
      <span class="sr-only">${escapeHtml(t("teams.loadingTitle"))}</span>
      ${skeletonCards}
    </div>
  `;
}

function renderEmpty() {
  teamsMeta.textContent = t("teams.emptyMeta");
  teamsContainer.innerHTML = `
    <div class="state-box">
      <h3>${escapeHtml(t("teams.emptyTitle"))}</h3>
      <p>${escapeHtml(t("teams.emptyDesc"))}</p>
      <button type="button" id="empty-team-reset-btn" class="btn btn-secondary">${escapeHtml(t("common.resetFilter"))}</button>
    </div>
  `;
  const emptyResetBtn = document.getElementById("empty-team-reset-btn");
  if (emptyResetBtn) {
    emptyResetBtn.addEventListener("click", resetFilters);
  }
}

function renderError(message) {
  teamsMeta.textContent = "";
  teamsContainer.innerHTML = `
    <div class="state-box" role="alert">
      <h3>${escapeHtml(t("teams.errorTitle"))}</h3>
      <p>${escapeHtml(message || t("teams.errorFallback"))}</p>
      <button type="button" id="retry-teams-btn" class="btn btn-primary">${escapeHtml(t("common.retry"))}</button>
    </div>
  `;
  const retryBtn = document.getElementById("retry-teams-btn");
  if (retryBtn) {
    retryBtn.addEventListener("click", loadTeamPosts);
  }
}

function renderTeamCard(post) {
  const categoryLabel = getCategoryLabel(post.category);
  const statusLabel = getTeamStatusLabel(post.status);
  const isOwner = Boolean(
    currentUser && currentUser.role === "student" && currentUser.id === post.creator_id
  );

  const sourceHtml = post.event_id && post.event_title
    ? `<a class="badge badge-role" href="event-detail.html?id=${encodeURIComponent(post.event_id)}">${escapeHtml(t("teams.sourceEvent", { title: post.event_title }))}</a>`
    : `<span class="badge badge-neutral">${escapeHtml(t("teams.sourceExternal"))}</span>`;

  const creatorDept = post.creator_department ? ` · ${escapeHtml(post.creator_department)}` : "";

  const waBtnHtml = isSafeHttpUrl(post.whatsapp_url)
    ? `
      <a
        class="btn btn-success btn-sm"
        href="${escapeHtml(post.whatsapp_url)}"
        target="_blank"
        rel="noopener noreferrer"
      >
        ${escapeHtml(t("teams.contactWa"))}
      </a>
    `
    : "";

  const ownerActionsHtml = isOwner
    ? `
      <button
        type="button"
        class="btn btn-secondary btn-sm"
        data-team-toggle="${post.id}"
        data-next-status="${post.status === "open" ? "closed" : "open"}"
      >
        ${escapeHtml(post.status === "open" ? t("teams.closeSearch") : t("teams.reopenSearch"))}
      </button>
      <button
        type="button"
        class="btn btn-danger-outline btn-sm"
        data-team-delete="${post.id}"
        data-team-name="${escapeHtml(post.competition_name)}"
      >
        ${escapeHtml(t("common.delete"))}
      </button>
    `
    : "";

  return `
    <article class="list-card">
      <div class="list-card-header">
        <div>
          <div class="badge-row" style="margin-bottom: var(--space-2);">
            <span class="badge badge-cat-${escapeHtml(post.category)}">${escapeHtml(categoryLabel)}</span>
            ${sourceHtml}
          </div>
          <h2 class="list-card-title">${escapeHtml(post.competition_name)}</h2>
          <p class="text-muted text-sm" style="margin-bottom: 0;">
            ${escapeHtml(t("teams.postedBy"))} <strong>${escapeHtml(post.creator_name || t("teams.defaultStudent"))}</strong>${creatorDept}
          </p>
        </div>
        <span class="badge badge-${escapeHtml(post.status)}">${escapeHtml(statusLabel)}</span>
      </div>

      <p class="list-card-desc" style="white-space: pre-line; color: var(--color-text);">
        ${escapeHtml(post.description)}
      </p>

      <div class="list-card-meta">
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("teams.rolesNeeded"))}</span>
          <strong>${escapeHtml(post.roles_needed)}</strong>
        </div>
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("teams.slotsNeeded"))}</span>
          <strong>${escapeHtml(t("teams.slotsValue", { count: post.slots_needed }))}</strong>
        </div>
        <div>
          <span class="list-card-meta-label">${escapeHtml(t("teams.postedAt"))}</span>
          <strong>${escapeHtml(formatDateWIB(post.created_at))}</strong>
        </div>
      </div>

      <div class="list-card-footer">
        <span class="text-muted text-sm">${escapeHtml(t("teams.waLabel"))} <strong>${escapeHtml(post.whatsapp_contact)}</strong></span>
        <div class="action-group">
          ${waBtnHtml}
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-team-copy="${post.id}"
          >
            ${escapeHtml(t("common.copyLink"))}
          </button>
          ${ownerActionsHtml}
        </div>
      </div>
    </article>
  `;
}

function renderCurrentView() {
  renderHeaderAction();
  renderEventDropdownOptions();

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

  teamsMeta.textContent = t("teams.showingMeta", { count: lastItems.length });
  teamsContainer.innerHTML = `<div class="stack-list">${lastItems.map(renderTeamCard).join("")}</div>`;
}

async function loadTeamPosts() {
  const requestId = ++activeRequestId;
  lastErrorMessage = null;
  renderLoading();
  try {
    const items = await apiRequest(buildApiQuery());
    if (requestId !== activeRequestId) {
      return;
    }
    lastItems = items;
    renderCurrentView();
  } catch (error) {
    if (requestId !== activeRequestId) {
      return;
    }
    lastItems = null;
    lastErrorMessage = error.message || "";
    renderError(lastErrorMessage);
  }
}

async function loadPublishedEventsForDropdown() {
  try {
    const data = await apiRequest("/api/events?limit=50");
    publishedEvents = Array.isArray(data?.items) ? data.items : [];
    renderEventDropdownOptions();
  } catch {
    publishedEvents = [];
  }
}

async function openTeamModal() {
  hideBoxAlert(teamModalAlert);
  teamForm.reset();
  if (publishedEvents.length === 0) {
    await loadPublishedEventsForDropdown();
  } else {
    renderEventDropdownOptions();
  }
  teamModal.classList.remove("hidden");
  eventSelect.focus();
}

function closeTeamModal() {
  teamModal.classList.add("hidden");
}

function clearSearchDebounce() {
  if (searchDebounceTimer) {
    window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
}

function applyFiltersFromForm() {
  clearSearchDebounce();
  filterState.q = searchInput.value;
  filterState.category = categorySelect.value;
  filterState.status = statusSelect.value;
  loadTeamPosts();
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
  statusSelect.value = "open";
  applyFiltersFromForm();
}

async function handleCreateTeamPost(submitEvent) {
  submitEvent.preventDefault();
  hideBoxAlert(teamModalAlert);

  const rawEventId = eventSelect.value;
  const eventId = rawEventId ? Number.parseInt(rawEventId, 10) : null;
  const competitionName = competitionInput.value.trim();
  const category = categoryInput.value;
  const slotsNeeded = Number.parseInt(teamForm.slots_needed.value, 10);
  const rolesNeeded = teamForm.roles_needed.value.trim();
  const whatsappContact = teamForm.whatsapp_contact.value.trim();
  const description = teamForm.description.value.trim();

  if (competitionName.length < 3) {
    showBoxAlert(teamModalAlert, "error", t("teams.errNameMin"));
    return;
  }
  if (Number.isNaN(slotsNeeded) || slotsNeeded < 1) {
    showBoxAlert(teamModalAlert, "error", t("teams.errSlotsMin"));
    return;
  }
  if (rolesNeeded.length < 2) {
    showBoxAlert(teamModalAlert, "error", t("teams.errRolesMin"));
    return;
  }
  const digitCount = whatsappContact.replace(/\D/g, "").length;
  if (digitCount < 9 || digitCount > 16) {
    showBoxAlert(teamModalAlert, "error", t("teams.errWaDigits"));
    return;
  }
  if (description.length < 10) {
    showBoxAlert(teamModalAlert, "error", t("teams.errDescMin"));
    return;
  }

  saveTeamBtn.disabled = true;
  saveTeamBtn.textContent = t("teams.publishing");

  try {
    await apiRequest("/api/teams", {
      method: "POST",
      body: {
        event_id: eventId,
        competition_name: competitionName,
        category,
        roles_needed: rolesNeeded,
        slots_needed: slotsNeeded,
        description,
        whatsapp_contact: whatsappContact,
      },
    });

    closeTeamModal();
    const createdMsg = t("teams.createdSuccess");
    showBoxAlert(pageAlert, "success", createdMsg);
    showToast({ message: createdMsg, type: "success" });
    await loadTeamPosts();
  } catch (error) {
    showBoxAlert(teamModalAlert, "error", error.message || t("teams.createError"));
  } finally {
    saveTeamBtn.disabled = false;
    saveTeamBtn.textContent = t("teams.publishBtn");
  }
}

async function handleToggleStatus(teamId, nextStatus, triggerBtn) {
  hideBoxAlert(pageAlert);
  triggerBtn.disabled = true;

  try {
    await apiRequest(`/api/teams/${teamId}/status`, {
      method: "PATCH",
      body: { status: nextStatus },
    });
    const message = nextStatus === "closed"
      ? t("teams.closedSuccess")
      : t("teams.reopenedSuccess");
    showBoxAlert(pageAlert, "success", message);
    showToast({ message, type: "success" });
    await loadTeamPosts();
  } catch (error) {
    const errMsg = error.message || t("teams.statusError");
    showBoxAlert(pageAlert, "error", errMsg);
    showToast({ message: errMsg, type: "error" });
    triggerBtn.disabled = false;
  }
}

async function handleDeletePost(teamId, name, triggerBtn) {
  if (!window.confirm(t("teams.confirmDelete", { name }))) {
    return;
  }

  hideBoxAlert(pageAlert);
  triggerBtn.disabled = true;

  try {
    await apiRequest(`/api/teams/${teamId}`, { method: "DELETE" });
    const msg = t("teams.deletedSuccess", { name });
    showBoxAlert(pageAlert, "success", msg);
    showToast({ message: msg, type: "success" });
    await loadTeamPosts();
  } catch (error) {
    const errMsg = error.message || t("teams.deleteError");
    showBoxAlert(pageAlert, "error", errMsg);
    showToast({ message: errMsg, type: "error" });
    triggerBtn.disabled = false;
  }
}

function bindEvents() {
  filterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    applyFiltersFromForm();
  });

  searchInput.addEventListener("input", scheduleSearchFilter);

  [categorySelect, statusSelect].forEach((select) => {
    select.addEventListener("change", applyFiltersFromForm);
  });

  resetBtn.addEventListener("click", resetFilters);

  eventSelect.addEventListener("change", () => {
    const selectedId = Number.parseInt(eventSelect.value || "", 10);
    if (Number.isNaN(selectedId)) {
      return;
    }
    const matched = publishedEvents.find((ev) => ev.id === selectedId);
    if (matched) {
      competitionInput.value = matched.title;
      categoryInput.value = matched.category;
    }
  });

  teamForm.addEventListener("submit", handleCreateTeamPost);
  closeTeamModalBtn.addEventListener("click", closeTeamModal);
  cancelTeamModalBtn.addEventListener("click", closeTeamModal);

  teamModal.addEventListener("click", (event) => {
    if (event.target === teamModal) {
      closeTeamModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !teamModal.classList.contains("hidden")) {
      closeTeamModal();
    }
  });

  teamsContainer.addEventListener("click", async (event) => {
    const copyBtn = event.target.closest("button[data-team-copy]");
    if (copyBtn) {
      const teamId = Number.parseInt(copyBtn.dataset.teamCopy || "", 10);
      const matched = Array.isArray(lastItems) ? lastItems.find((item) => item.id === teamId) : null;
      if (matched) {
        const shareUrl = matched.event_id
          ? new URL(`event-detail.html?id=${encodeURIComponent(matched.event_id)}`, window.location.href).href
          : window.location.href;
        const summary = `${matched.competition_name} (${matched.roles_needed}) — myITS Activity\n${shareUrl}`;
        try {
          await copyTextToClipboard(summary);
          showToast({ message: t("toast.linkCopied"), type: "success" });
        } catch {
          showToast({ message: t("toast.copyFailed"), type: "error" });
        }
      }
      return;
    }

    const toggleBtn = event.target.closest("button[data-team-toggle]");
    if (toggleBtn) {
      const teamId = Number.parseInt(toggleBtn.dataset.teamToggle || "", 10);
      const nextStatus = toggleBtn.dataset.nextStatus;
      if (!Number.isNaN(teamId) && (nextStatus === "open" || nextStatus === "closed")) {
        handleToggleStatus(teamId, nextStatus, toggleBtn);
      }
      return;
    }

    const deleteBtn = event.target.closest("button[data-team-delete]");
    if (deleteBtn) {
      const teamId = Number.parseInt(deleteBtn.dataset.teamDelete || "", 10);
      const name = deleteBtn.dataset.teamName || `#${teamId}`;
      if (!Number.isNaN(teamId)) {
        handleDeletePost(teamId, name, deleteBtn);
      }
    }
  });

  window.addEventListener("sinergi:langchange", renderCurrentView);
}

async function init() {
  currentUser = await getCurrentUser();
  renderNavbar(currentUser, "teams");
  renderHeaderAction();
  bindEvents();
  await loadTeamPosts();
}

init();
