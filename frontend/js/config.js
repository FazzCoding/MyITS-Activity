import { getLocale, t } from "./i18n.js";

function resolveApiBaseUrl() {
  const { protocol, hostname, port } = window.location;
  const isLocalHost = hostname === "localhost" || hostname === "127.0.0.1" || protocol === "file:";

  if (port === "8000" || !isLocalHost) {
    return "";
  }
  return "http://127.0.0.1:8000";
}

export const API_BASE_URL = resolveApiBaseUrl();
export const TOKEN_STORAGE_KEY = "sinergi_its_token";

export function getCategoryLabel(value) {
  return t(`cat.${value}`) === `cat.${value}` ? String(value || "") : t(`cat.${value}`);
}

export function getTypeLabel(value) {
  return t(`type.${value}`) === `type.${value}` ? String(value || "") : t(`type.${value}`);
}

export function getEventStatusLabel(value) {
  return t(`eventStatus.${value}`) === `eventStatus.${value}`
    ? String(value || "")
    : t(`eventStatus.${value}`);
}

export function getAvailabilityLabel(value) {
  return t(`availability.${value}`) === `availability.${value}`
    ? String(value || "")
    : t(`availability.${value}`);
}

export function getTeamStatusLabel(value) {
  return t(`teamStatus.${value}`) === `teamStatus.${value}`
    ? String(value || "")
    : t(`teamStatus.${value}`);
}

export function getRoleLabel(value) {
  return t(`role.${value}`) === `role.${value}` ? String(value || "") : t(`role.${value}`);
}

export function formatDateWIB(isoString) {
  if (!isoString) {
    return "-";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  const formatted = new Intl.DateTimeFormat(getLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(date);

  return `${formatted} WIB`;
}

export function formatShortDateWIB(isoString) {
  if (!isoString) {
    return "-";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat(getLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

const CATEGORY_ICON_SVGS = {
  minat_bakat: `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"></path>
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"></path>
      <path d="M4 22h16"></path>
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"></path>
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"></path>
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"></path>
    </svg>
  `,
  kewirausahaan: `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17"></polyline>
      <polyline points="16 7 22 7 22 13"></polyline>
    </svg>
  `,
  keilmiahan: `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path>
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>
    </svg>
  `,
  manajerial: `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect width="8" height="4" x="8" y="2" rx="1" ry="1"></rect>
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path>
      <path d="m9 14 2 2 4-4"></path>
    </svg>
  `,
};

export function getCategoryIconSvg(category) {
  return CATEGORY_ICON_SVGS[category] || CATEGORY_ICON_SVGS.keilmiahan;
}

export function isSafeHttpUrl(url) {
  if (!url || typeof url !== "string") {
    return false;
  }
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const wibDayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getDeadlineUrgency(deadlineIso, availability = "open") {
  if (availability !== "open" || !deadlineIso) {
    return null;
  }
  const deadlineDate = new Date(deadlineIso);
  if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
    return null;
  }

  const todayKey = wibDayFormatter.format(new Date());
  const deadlineKey = wibDayFormatter.format(deadlineDate);
  const [ty, tm, td] = todayKey.split("-").map(Number);
  const [dy, dm, dd] = deadlineKey.split("-").map(Number);
  const diffDays = Math.round(
    (Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86400000
  );

  if (diffDays < 0 || diffDays > 3) {
    return null;
  }

  return {
    daysLeft: diffDays,
    label: diffDays === 0 ? t("urgency.today") : t("urgency.daysLeft", { days: diffDays }),
    isToday: diffDays === 0,
  };
}

export async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.style.pointerEvents = "none";
  document.body.appendChild(textarea);
  textarea.select();
  const ok = document.execCommand("copy");
  textarea.remove();
  if (!ok) {
    throw new Error("Copy failed");
  }
  return true;
}
