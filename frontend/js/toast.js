import { escapeHtml } from "./config.js";
import { t } from "./i18n.js";

const TOAST_CONTAINER_ID = "toast-container";
const MAX_VISIBLE_TOASTS = 4;
const DEFAULT_DURATION_MS = 3500;

const TOAST_ICONS = {
  success: `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10"></circle>
      <path d="m9 12 2 2 4-4"></path>
    </svg>
  `,
  error: `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10"></circle>
      <line x1="12" x2="12" y1="8" y2="12"></line>
      <line x1="12" x2="12.01" y1="16" y2="16"></line>
    </svg>
  `,
  info: `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10"></circle>
      <line x1="12" x2="12" y1="16" y2="12"></line>
      <line x1="12" x2="12.01" y1="8" y2="8"></line>
    </svg>
  `,
};

const CLOSE_ICON_SVG = `
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M18 6 6 18"></path>
    <path d="m6 6 12 12"></path>
  </svg>
`;

function getOrCreateContainer() {
  let container = document.getElementById(TOAST_CONTAINER_ID);
  if (!container) {
    container = document.createElement("div");
    container.id = TOAST_CONTAINER_ID;
    container.className = "toast-container";
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-atomic", "false");
    document.body.appendChild(container);
  }
  return container;
}

export function showToast({ title, message, type = "info", duration = DEFAULT_DURATION_MS } = {}) {
  if (!message) {
    return;
  }

  const normalizedType = type === "success" || type === "error" ? type : "info";
  const resolvedTitle = title || t("toast.title");
  const container = getOrCreateContainer();

  while (container.children.length >= MAX_VISIBLE_TOASTS) {
    container.firstElementChild?.remove();
  }

  const toastEl = document.createElement("div");
  toastEl.className = `toast toast--${normalizedType}`;
  toastEl.setAttribute("role", normalizedType === "error" ? "alert" : "status");
  toastEl.innerHTML = `
    <div class="toast-header">
      <div class="toast-title-wrap">
        <span class="toast-icon toast-icon--${normalizedType}">
          ${TOAST_ICONS[normalizedType]}
        </span>
        <span class="toast-title">${escapeHtml(resolvedTitle)}</span>
      </div>
      <button type="button" class="toast-close-btn" aria-label="${escapeHtml(t("common.close"))}">
        ${CLOSE_ICON_SVG}
      </button>
    </div>
    <div class="toast-body">${escapeHtml(message)}</div>
  `;

  let dismissTimer = null;
  let isDismissed = false;

  function dismiss() {
    if (isDismissed) {
      return;
    }
    isDismissed = true;
    if (dismissTimer) {
      window.clearTimeout(dismissTimer);
    }
    toastEl.classList.add("is-leaving");
    window.setTimeout(() => {
      toastEl.remove();
    }, 180);
  }

  function scheduleDismiss() {
    if (duration > 0) {
      dismissTimer = window.setTimeout(dismiss, duration);
    }
  }

  const closeBtn = toastEl.querySelector(".toast-close-btn");
  if (closeBtn) {
    closeBtn.addEventListener("click", dismiss);
  }

  toastEl.addEventListener("mouseenter", () => {
    if (dismissTimer) {
      window.clearTimeout(dismissTimer);
    }
  });
  toastEl.addEventListener("mouseleave", scheduleDismiss);

  container.appendChild(toastEl);
  scheduleDismiss();
}
