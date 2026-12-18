import { apiRequest, clearStoredToken, getStoredToken } from "./api.js";
import { escapeHtml, getRoleLabel } from "./config.js";
import { applyTranslations, getLang, setLang, t } from "./i18n.js";
import { initQuickSearch, renderQuickSearchTriggerHtml } from "./quick-search.js";
import { bindThemeToggleButton } from "./theme.js";
import { showToast } from "./toast.js";

const NAV_ICONS = {
  explore: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10"></circle>
      <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon>
    </svg>
  `,
  calendar: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect width="18" height="18" x="3" y="4" rx="2" ry="2"></rect>
      <line x1="16" x2="16" y1="2" y2="6"></line>
      <line x1="8" x2="8" y1="2" y2="6"></line>
      <line x1="3" x2="21" y1="10" y2="10"></line>
    </svg>
  `,
  teams: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"></path>
      <circle cx="9" cy="7" r="4"></circle>
      <path d="M22 21v-2a4 4 0 0 0-3-3.87"></path>
      <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
    </svg>
  `,
  bookmarks: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
    </svg>
  `,
  organizer: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect width="20" height="14" x="2" y="7" rx="2" ry="2"></rect>
      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path>
    </svg>
  `,
  admin: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
      <path d="m9 12 2 2 4-4"></path>
    </svg>
  `,
  settings: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="21" x2="14" y1="4" y2="4"></line>
      <line x1="10" x2="3" y1="4" y2="4"></line>
      <line x1="21" x2="12" y1="12" y2="12"></line>
      <line x1="8" x2="3" y1="12" y2="12"></line>
      <line x1="21" x2="16" y1="20" y2="20"></line>
      <line x1="12" x2="3" y1="20" y2="20"></line>
      <line x1="14" x2="14" y1="2" y2="6"></line>
      <line x1="8" x2="8" y1="10" y2="14"></line>
      <line x1="16" x2="16" y1="18" y2="22"></line>
    </svg>
  `,
  personalization: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor"></circle>
      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor"></circle>
      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor"></circle>
      <circle cx="6.5" cy="12.5" r=".5" fill="currentColor"></circle>
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"></path>
    </svg>
  `,
  menu: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="4" x2="20" y1="6" y2="6"></line>
      <line x1="4" x2="20" y1="12" y2="12"></line>
      <line x1="4" x2="20" y1="18" y2="18"></line>
    </svg>
  `,
  close: `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M18 6 6 18"></path>
      <path d="m6 6 12 12"></path>
    </svg>
  `,
};

let lastNavbarState = null;
let hasBoundGlobalShellListeners = false;

export async function getCurrentUser() {
  if (!getStoredToken()) {
    return null;
  }

  try {
    return await apiRequest("/api/auth/me");
  } catch {
    clearStoredToken();
    return null;
  }
}

export function logout(redirectTo = "index.html") {
  clearStoredToken();
  window.location.href = redirectTo;
}

export function getDefaultHomeByRole(role) {
  if (role === "organizer") {
    return "organizer.html";
  }
  if (role === "admin") {
    return "admin.html";
  }
  return "index.html";
}

export function getSafeNextUrl(defaultUrl = "index.html") {
  const params = new URLSearchParams(window.location.search);
  const next = params.get("next");
  if (!next) {
    return defaultUrl;
  }

  // Strictly allow only relative same-origin paths (block scheme prefixes, protocol-relative //, and backslashes).
  const trimmed = next.trim();
  if (!trimmed || trimmed.startsWith("/") || trimmed.includes("\\") || /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return defaultUrl;
  }

  try {
    const resolved = new URL(trimmed, window.location.origin);
    if (resolved.origin !== window.location.origin) {
      return defaultUrl;
    }
    const cleanPath = resolved.pathname.replace(/^\/+/, "");
    const allowedPages = new Set([
      "index.html",
      "calendar.html",
      "teams.html",
      "event-detail.html",
      "bookmarks.html",
      "organizer.html",
      "admin.html",
      "settings.html",
      "personalization.html",
    ]);
    if (!allowedPages.has(cleanPath)) {
      return defaultUrl;
    }
    return `${cleanPath}${resolved.search}${resolved.hash}`;
  } catch {
    return defaultUrl;
  }
}

export async function requireAuth(allowedRoles = []) {
  const user = await getCurrentUser();
  if (!user) {
    const currentPath = `${window.location.pathname.split("/").pop() || "index.html"}${window.location.search}`;
    window.location.href = `login.html?next=${encodeURIComponent(currentPath)}`;
    return null;
  }

  if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
    window.location.href = getDefaultHomeByRole(user.role);
    return null;
  }

  return user;
}

function getNavGroups(user) {
  const mainLinks = [
    { href: "index.html", label: t("nav.explore"), key: "explore" },
    { href: "calendar.html", label: t("nav.calendar"), key: "calendar" },
    { href: "teams.html", label: t("nav.teams"), key: "teams" },
  ];

  const roleLinks = [];
  if (user?.role === "student") {
    roleLinks.push({ href: "bookmarks.html", label: t("nav.bookmarks"), key: "bookmarks" });
  } else if (user?.role === "organizer") {
    roleLinks.push({ href: "organizer.html", label: t("nav.organizer"), key: "organizer" });
  } else if (user?.role === "admin") {
    roleLinks.push({ href: "admin.html", label: t("nav.admin"), key: "admin" });
  }

  const settingsLinks = [
    { href: "settings.html", label: t("nav.settings"), key: "settings" },
    { href: "personalization.html", label: t("nav.personalization"), key: "personalization" },
  ];

  return { mainLinks, roleLinks, settingsLinks };
}

function renderSidebarLink(item, activePage) {
  const activeClass = item.key === activePage ? " is-active" : "";
  const ariaCurrent = item.key === activePage ? ' aria-current="page"' : "";
  const iconSvg = NAV_ICONS[item.key] || "";
  return `
    <a class="sidebar-link${activeClass}" href="${item.href}"${ariaCurrent}>
      ${iconSvg}
      <span>${escapeHtml(item.label)}</span>
    </a>
  `;
}

function renderBrandHtml() {
  return `
    <a class="brand" href="index.html" aria-label="myITS Activity">
      <img
        class="brand-logo brand-logo--light"
        src="assets/logo-myits-blue.svg"
        alt="myITS"
        width="67"
        height="24"
      >
      <img
        class="brand-logo brand-logo--dark"
        src="assets/logo-myits-white.svg"
        alt="myITS"
        width="67"
        height="24"
      >
      <span class="brand-app-name">Activity</span>
    </a>
  `;
}

function renderLangSwitchHtml() {
  const current = getLang();
  return `
    <div class="lang-switch" role="group" aria-label="${escapeHtml(t("nav.langAria"))}">
      <button
        type="button"
        class="lang-btn${current === "id" ? " is-active" : ""}"
        data-set-lang="id"
        aria-pressed="${current === "id"}"
      >ID</button>
      <button
        type="button"
        class="lang-btn${current === "en" ? " is-active" : ""}"
        data-set-lang="en"
        aria-pressed="${current === "en"}"
      >EN</button>
    </div>
  `;
}

function bindLangSwitcher(root) {
  root.querySelectorAll("button[data-set-lang]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetLang = btn.dataset.setLang;
      if (targetLang && targetLang !== getLang()) {
        const nextLang = setLang(targetLang);
        showToast({
          message: nextLang === "en" ? t("toast.langEn") : t("toast.langId"),
          type: "info",
        });
      }
    });
  });
}

function bindGlobalShellListenersOnce() {
  if (hasBoundGlobalShellListeners) {
    return;
  }
  hasBoundGlobalShellListeners = true;

  window.addEventListener("sinergi:langchange", () => {
    if (lastNavbarState) {
      renderNavbar(lastNavbarState.user, lastNavbarState.activePage);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") {
      return;
    }
    const sidebar = document.getElementById("app-sidebar");
    const backdrop = document.getElementById("sidebar-backdrop");
    const openBtn = document.getElementById("sidebar-open-btn");
    if (sidebar && sidebar.classList.contains("is-open")) {
      sidebar.classList.remove("is-open");
      if (backdrop) backdrop.classList.add("hidden");
      if (openBtn) openBtn.setAttribute("aria-expanded", "false");
    }
  });
}

function renderAuthTopbar(authTopbar) {
  authTopbar.className = "auth-topbar";
  authTopbar.innerHTML = `
    <div class="auth-topbar-inner">
      ${renderBrandHtml()}
      <div class="topbar-controls">
        ${renderLangSwitchHtml()}
        <button type="button" id="theme-toggle-btn" class="icon-btn"></button>
      </div>
    </div>
  `;
  bindLangSwitcher(authTopbar);
  bindThemeToggleButton(document.getElementById("theme-toggle-btn"));
}

export function renderNavbar(user, activePage = "") {
  lastNavbarState = { user, activePage };
  bindGlobalShellListenersOnce();
  applyTranslations(document);

  const authTopbar = document.getElementById("auth-topbar");
  if (authTopbar) {
    renderAuthTopbar(authTopbar);
    return;
  }

  const sidebar = document.getElementById("app-sidebar");
  const topbar = document.getElementById("app-topbar");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (!sidebar || !topbar) {
    return;
  }

  const wasOpen = sidebar.classList.contains("is-open");
  const { mainLinks, roleLinks, settingsLinks } = getNavGroups(user);
  const mainNavHtml = mainLinks.map((item) => renderSidebarLink(item, activePage)).join("");
  const roleNavHtml = roleLinks.length > 0
    ? `
      <div class="sidebar-section-label">${escapeHtml(t("nav.sectionAccount"))}</div>
      ${roleLinks.map((item) => renderSidebarLink(item, activePage)).join("")}
    `
    : "";
  const settingsNavHtml = `
    <div class="sidebar-section-bottom">
      <div class="sidebar-section-label">${escapeHtml(t("nav.sectionSettings"))}</div>
      ${settingsLinks.map((item) => renderSidebarLink(item, activePage)).join("")}
    </div>
  `;

  sidebar.innerHTML = `
    <div class="sidebar-header">
      ${renderBrandHtml()}
      <button
        type="button"
        id="sidebar-close-btn"
        class="icon-btn sidebar-close-btn"
        aria-label="${escapeHtml(t("nav.closeMenu"))}"
      >
        ${NAV_ICONS.close}
      </button>
    </div>
    <nav class="sidebar-nav" aria-label="${escapeHtml(t("nav.mainAria"))}">
      <div class="sidebar-section-label">${escapeHtml(t("nav.sectionMain"))}</div>
      ${mainNavHtml}
      ${roleNavHtml}
      ${settingsNavHtml}
    </nav>
  `;

  const actionsHtml = user
    ? `
      <div class="user-summary">
        <span class="user-name">${escapeHtml(user.name)}</span>
        <span class="badge badge-role">${escapeHtml(getRoleLabel(user.role))}</span>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" id="logout-btn">${escapeHtml(t("nav.logout"))}</button>
    `
    : `
      <a class="btn btn-secondary btn-sm" href="login.html">${escapeHtml(t("nav.login"))}</a>
      <a class="btn btn-primary btn-sm" href="register.html">${escapeHtml(t("nav.register"))}</a>
    `;

  topbar.innerHTML = `
    <div class="topbar-inner">
      <div class="topbar-left">
        <button
          type="button"
          id="sidebar-open-btn"
          class="icon-btn menu-hamburger-btn"
          aria-label="${escapeHtml(t("nav.openMenu"))}"
          aria-expanded="${String(wasOpen)}"
          aria-controls="app-sidebar"
        >
          ${NAV_ICONS.menu}
        </button>
        ${renderQuickSearchTriggerHtml()}
      </div>
      <div class="topbar-right">
        ${actionsHtml}
      </div>
    </div>
  `;

  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", () => logout("index.html"));
  }

  const openBtn = document.getElementById("sidebar-open-btn");
  const closeBtn = document.getElementById("sidebar-close-btn");

  function setDrawerOpen(isOpen) {
    sidebar.classList.toggle("is-open", isOpen);
    if (backdrop) {
      backdrop.classList.toggle("hidden", !isOpen);
    }
    if (openBtn) {
      openBtn.setAttribute("aria-expanded", String(isOpen));
    }
  }

  if (openBtn) {
    openBtn.addEventListener("click", () => setDrawerOpen(true));
  }
  if (closeBtn) {
    closeBtn.addEventListener("click", () => setDrawerOpen(false));
  }
  if (backdrop) {
    backdrop.onclick = () => setDrawerOpen(false);
  }

  initQuickSearch(user);
}
