import { apiRequest } from "./api.js";
import { getCurrentUser, renderNavbar } from "./auth.js";
import {
  escapeHtml,
  getAvailabilityLabel,
  getCategoryLabel,
  getTypeLabel,
} from "./config.js";
import { getLocale, t } from "./i18n.js";

const MAX_PILLS_PER_CELL = 2;
const MAX_DOTS_PER_CELL = 3;

const prevBtn = document.getElementById("cal-prev-btn");
const nextBtn = document.getElementById("cal-next-btn");
const todayBtn = document.getElementById("cal-today-btn");
const monthLabel = document.getElementById("cal-month-label");
const categorySelect = document.getElementById("cal-filter-category");
const dateTypeSelect = document.getElementById("cal-filter-date-type");
const bookmarkFilterWrap = document.getElementById("cal-bookmark-filter-wrap");
const bookmarkedOnlyCheckbox = document.getElementById("cal-bookmarked-only");
const statusContainer = document.getElementById("calendar-status-container");
const calendarWrapper = document.getElementById("calendar-wrapper");
const calendarGrid = document.getElementById("calendar-grid");
const agendaPanel = document.getElementById("calendar-agenda-panel");

const wibDateKeyFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const todayKey = wibDateKeyFormatter.format(new Date());
const [todayYear, todayMonth] = todayKey.split("-").map((part) => Number.parseInt(part, 10));

let currentUser = null;
let allEvents = [];
let bookmarkedIds = new Set();
let isLoaded = false;
let lastLoadError = null;

const state = {
  year: todayYear,
  month: todayMonth - 1,
  selectedDateKey: todayKey,
  category: "",
  dateType: "all",
  bookmarkedOnly: false,
};

function formatMonthTitle(year, monthIndex) {
  return new Intl.DateTimeFormat(getLocale(), {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, monthIndex, 1)));
}

function formatFullDate(dateKey) {
  return new Intl.DateTimeFormat(getLocale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parseDateKeyToUtcDate(dateKey));
}

function formatShortDate(dateKey) {
  return new Intl.DateTimeFormat(getLocale(), {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(parseDateKeyToUtcDate(dateKey));
}

function toWibDateKey(isoString) {
  if (!isoString) {
    return null;
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return wibDateKeyFormatter.format(date);
}

function toWibTimeLabel(isoString) {
  if (!isoString) {
    return "-";
  }
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  const formatted = new Intl.DateTimeFormat(getLocale(), {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  return `${formatted} WIB`;
}

function parseDateKeyToUtcDate(dateKey) {
  const [y, m, d] = dateKey.split("-").map((part) => Number.parseInt(part, 10));
  return new Date(Date.UTC(y, m - 1, d));
}

function formatDateKey(year, monthIndex, day) {
  const pad = (num) => String(num).padStart(2, "0");
  return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
}

function buildEntriesByDate() {
  const map = new Map();

  function addEntry(dateKey, entry) {
    if (!dateKey) {
      return;
    }
    if (!map.has(dateKey)) {
      map.set(dateKey, []);
    }
    map.get(dateKey).push(entry);
  }

  for (const event of allEvents) {
    if (state.category && event.category !== state.category) {
      continue;
    }
    if (state.bookmarkedOnly && !bookmarkedIds.has(event.id)) {
      continue;
    }

    if (state.dateType === "all" || state.dateType === "deadline") {
      addEntry(toWibDateKey(event.deadline), {
        kind: "deadline",
        kindLabel: t("calendar.pillDeadline"),
        timeLabel: toWibTimeLabel(event.deadline),
        event,
      });
    }

    if ((state.dateType === "all" || state.dateType === "start_date") && event.start_date) {
      addEntry(toWibDateKey(event.start_date), {
        kind: "start",
        kindLabel: t("calendar.pillStart"),
        timeLabel: toWibTimeLabel(event.start_date),
        event,
      });
    }
  }

  for (const entries of map.values()) {
    entries.sort((a, b) => {
      if (a.kind !== b.kind) {
        return a.kind === "deadline" ? -1 : 1;
      }
      return a.timeLabel.localeCompare(b.timeLabel);
    });
  }

  return map;
}

function buildMonthCells(year, monthIndex) {
  const firstDayUtc = new Date(Date.UTC(year, monthIndex, 1));
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const daysInPrevMonth = new Date(Date.UTC(year, monthIndex, 0)).getUTCDate();

  // Convert JS Sunday=0..Saturday=6 to Monday=0..Sunday=6.
  const startOffset = (firstDayUtc.getUTCDay() + 6) % 7;
  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;

  const prevMonthDate = new Date(Date.UTC(year, monthIndex - 1, 1));
  const nextMonthDate = new Date(Date.UTC(year, monthIndex + 1, 1));

  const cells = [];
  for (let index = 0; index < totalCells; index += 1) {
    const dayNumber = index - startOffset + 1;
    if (dayNumber < 1) {
      const prevDay = daysInPrevMonth + dayNumber;
      cells.push({
        day: prevDay,
        dateKey: formatDateKey(prevMonthDate.getUTCFullYear(), prevMonthDate.getUTCMonth(), prevDay),
        isOutside: true,
      });
    } else if (dayNumber > daysInMonth) {
      const nextDay = dayNumber - daysInMonth;
      cells.push({
        day: nextDay,
        dateKey: formatDateKey(nextMonthDate.getUTCFullYear(), nextMonthDate.getUTCMonth(), nextDay),
        isOutside: true,
      });
    } else {
      cells.push({
        day: dayNumber,
        dateKey: formatDateKey(year, monthIndex, dayNumber),
        isOutside: false,
      });
    }
  }

  return cells;
}

function renderCalendarCell(cell, entries) {
  const classes = ["cal-cell"];
  if (cell.isOutside) classes.push("is-outside");
  if (cell.dateKey === state.selectedDateKey) classes.push("is-selected");

  const isToday = cell.dateKey === todayKey;
  const visiblePills = entries.slice(0, MAX_PILLS_PER_CELL);
  const hiddenCount = entries.length - visiblePills.length;

  const pillsHtml = visiblePills
    .map((entry) => {
      const pillClass = entry.kind === "deadline" ? "cal-pill--deadline" : "cal-pill--start";
      const label = `${entry.kindLabel}: ${entry.event.title}`;
      return `
        <a
          class="cal-pill ${pillClass}"
          href="event-detail.html?id=${encodeURIComponent(entry.event.id)}"
          title="${escapeHtml(label)} (${escapeHtml(entry.timeLabel)})"
        >
          ${escapeHtml(label)}
        </a>
      `;
    })
    .join("");

  const moreHtml = hiddenCount > 0
    ? `<span class="cal-more-indicator">${escapeHtml(t("calendar.moreItems", { count: hiddenCount }))}</span>`
    : "";

  const visibleDots = entries.slice(0, MAX_DOTS_PER_CELL);
  const dotsHtml = visibleDots
    .map((entry) => `<span class="cal-dot cal-dot--${entry.kind}" aria-hidden="true"></span>`)
    .join("");
  const dotMoreHtml = entries.length > MAX_DOTS_PER_CELL
    ? `<span class="cal-dot-more">+</span>`
    : "";

  const ariaLabel = t("calendar.cellAria", {
    date: formatFullDate(cell.dateKey),
    count: entries.length,
  });

  return `
    <div
      class="${classes.join(" ")}"
      data-date-key="${cell.dateKey}"
      role="button"
      tabindex="0"
      aria-label="${escapeHtml(ariaLabel)}"
    >
      <div class="cal-cell-head">
        <span class="cal-day-num${isToday ? " is-today" : ""}">${cell.day}</span>
      </div>
      <div class="cal-cell-events">
        ${pillsHtml}
        ${moreHtml}
      </div>
      <div class="cal-cell-dots">
        ${dotsHtml}
        ${dotMoreHtml}
      </div>
    </div>
  `;
}

function renderAgendaPanel(entriesByDate) {
  const selectedEntries = entriesByDate.get(state.selectedDateKey) || [];
  const selectedDateLabel = formatFullDate(state.selectedDateKey);

  const monthPrefix = formatDateKey(state.year, state.month, 1).slice(0, 7);
  const activeDatesInMonth = Array.from(entriesByDate.keys())
    .filter((key) => key.startsWith(monthPrefix))
    .sort();

  const totalMonthAgenda = activeDatesInMonth.reduce(
    (sum, key) => sum + (entriesByDate.get(key)?.length || 0),
    0
  );
  const currentMonthName = formatMonthTitle(state.year, state.month);

  let bodyHtml = "";
  if (selectedEntries.length === 0) {
    const quickJumpHtml = activeDatesInMonth.length > 0
      ? `
        <p class="text-muted text-sm" style="margin-bottom: var(--space-3);">
          ${escapeHtml(t("calendar.datesWithAgenda", { month: currentMonthName }))}
        </p>
        <div class="action-group">
          ${activeDatesInMonth
            .map((dateKey) => {
              const label = formatShortDate(dateKey);
              const count = entriesByDate.get(dateKey)?.length || 0;
              return `
                <button type="button" class="btn btn-secondary btn-sm" data-jump-date="${dateKey}">
                  ${escapeHtml(label)} (${count})
                </button>
              `;
            })
            .join("")}
        </div>
      `
      : `<p class="text-muted text-sm" style="margin-bottom: 0;">${escapeHtml(t("calendar.noAgendaMonth", { month: currentMonthName }))}</p>`;

    bodyHtml = `
      <p class="text-muted text-sm" style="margin-bottom: var(--space-3);">
        ${escapeHtml(t("calendar.noAgendaDay"))}
      </p>
      ${quickJumpHtml}
    `;
  } else {
    bodyHtml = `
      <div class="stack-list">
        ${selectedEntries
          .map((entry) => {
            const ev = entry.event;
            const catLabel = getCategoryLabel(ev.category);
            const typeLabel = getTypeLabel(ev.type);
            const availLabel = getAvailabilityLabel(ev.availability);
            const kindBadgeClass = entry.kind === "deadline" ? "badge-closed" : "badge-role";
            const kindFullLabel = entry.kind === "deadline"
              ? t("calendar.dateTypeDeadline")
              : t("calendar.dateTypeStart");
            const organizerText = t("common.byOrganizer", {
              name: ev.organizer_name || t("common.defaultOrganizer"),
            });

            return `
              <article class="agenda-item">
                <div class="agenda-item-main">
                  <div class="badge-row">
                    <span class="badge ${kindBadgeClass}">${escapeHtml(kindFullLabel)} · ${escapeHtml(entry.timeLabel)}</span>
                    <span class="badge badge-cat-${escapeHtml(ev.category)}">${escapeHtml(catLabel)}</span>
                    <span class="badge badge-neutral">${escapeHtml(typeLabel)}</span>
                    <span class="badge badge-${escapeHtml(ev.availability)}">${escapeHtml(availLabel)}</span>
                  </div>
                  <h3 class="agenda-item-title">
                    <a href="event-detail.html?id=${encodeURIComponent(ev.id)}">${escapeHtml(ev.title)}</a>
                  </h3>
                  <p class="text-muted text-sm" style="margin-bottom: 0;">
                    ${escapeHtml(organizerText)}
                  </p>
                </div>
                <a class="btn btn-secondary btn-sm" href="event-detail.html?id=${encodeURIComponent(ev.id)}">
                  ${escapeHtml(t("common.viewDetail"))}
                </a>
              </article>
            `;
          })
          .join("")}
      </div>
    `;
  }

  agendaPanel.classList.remove("hidden");
  agendaPanel.innerHTML = `
    <div class="calendar-agenda-header">
      <h2>${escapeHtml(t("calendar.agendaHeading", { date: selectedDateLabel }))}</h2>
      <span class="badge badge-neutral">${escapeHtml(t("calendar.monthCount", { count: totalMonthAgenda, month: currentMonthName }))}</span>
    </div>
    ${bodyHtml}
  `;
}

function renderCalendar() {
  monthLabel.textContent = formatMonthTitle(state.year, state.month);
  const entriesByDate = buildEntriesByDate();
  const cells = buildMonthCells(state.year, state.month);

  calendarGrid.innerHTML = cells
    .map((cell) => renderCalendarCell(cell, entriesByDate.get(cell.dateKey) || []))
    .join("");

  calendarWrapper.classList.remove("hidden");
  renderAgendaPanel(entriesByDate);
}

function renderLoadError(message) {
  statusContainer.innerHTML = `
    <div class="state-box" role="alert">
      <h3>${escapeHtml(t("calendar.errorTitle"))}</h3>
      <p>${escapeHtml(message || t("calendar.errorFallback"))}</p>
      <button type="button" id="retry-calendar-btn" class="btn btn-primary">${escapeHtml(t("common.retry"))}</button>
    </div>
  `;
  const retryBtn = document.getElementById("retry-calendar-btn");
  if (retryBtn) {
    retryBtn.addEventListener("click", loadData);
  }
}

function selectDate(dateKey, shouldScrollOnMobile = false) {
  const [y, m] = dateKey.split("-").map((part) => Number.parseInt(part, 10));
  state.selectedDateKey = dateKey;
  state.year = y;
  state.month = m - 1;
  renderCalendar();

  if (shouldScrollOnMobile && window.innerWidth <= 768) {
    agendaPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function shiftMonth(delta) {
  const target = new Date(Date.UTC(state.year, state.month + delta, 1));
  state.year = target.getUTCFullYear();
  state.month = target.getUTCMonth();

  const targetPrefix = formatDateKey(state.year, state.month, 1).slice(0, 7);
  if (todayKey.startsWith(targetPrefix)) {
    state.selectedDateKey = todayKey;
  } else {
    state.selectedDateKey = formatDateKey(state.year, state.month, 1);
  }
  renderCalendar();
}

async function fetchAllPublishedEvents() {
  const firstPage = await apiRequest("/api/events?page=1&limit=50");
  const combined = Array.isArray(firstPage?.items) ? [...firstPage.items] : [];
  const totalPages = Number(firstPage?.total_pages || 1);

  if (totalPages > 1) {
    const requests = [];
    for (let page = 2; page <= totalPages; page += 1) {
      requests.push(apiRequest(`/api/events?page=${page}&limit=50`));
    }
    const restPages = await Promise.all(requests);
    for (const pageData of restPages) {
      if (Array.isArray(pageData?.items)) {
        combined.push(...pageData.items);
      }
    }
  }

  return combined;
}

async function loadData() {
  isLoaded = false;
  lastLoadError = null;
  calendarWrapper.classList.add("hidden");
  agendaPanel.classList.add("hidden");
  const skeletonCells = Array.from({ length: 14 }, () => `
    <div class="skeleton-cal-cell" aria-hidden="true">
      <span class="skeleton skeleton-line" style="width: 24px; height: 20px;"></span>
      <span class="skeleton skeleton-line" style="height: 18px;"></span>
      <span class="skeleton skeleton-line" style="width: 72%; height: 18px;"></span>
    </div>
  `).join("");

  statusContainer.innerHTML = `
    <div class="calendar-card" aria-busy="true" aria-label="${escapeHtml(t("calendar.loadingTitle"))}">
      <span class="sr-only">${escapeHtml(t("calendar.loadingTitle"))}</span>
      <div class="skeleton-calendar-grid">${skeletonCells}</div>
    </div>
  `;

  try {
    const eventsPromise = fetchAllPublishedEvents();
    const bookmarksPromise = currentUser && currentUser.role === "student"
      ? apiRequest("/api/bookmarks/me").catch(() => [])
      : Promise.resolve([]);

    const [events, bookmarks] = await Promise.all([eventsPromise, bookmarksPromise]);
    allEvents = events;
    bookmarkedIds = new Set(
      Array.isArray(bookmarks) ? bookmarks.map((item) => item.event_id) : []
    );

    isLoaded = true;
    statusContainer.innerHTML = "";
    renderCalendar();
  } catch (error) {
    lastLoadError = error.message || "";
    renderLoadError(lastLoadError);
  }
}

function bindEvents() {
  prevBtn.addEventListener("click", () => shiftMonth(-1));
  nextBtn.addEventListener("click", () => shiftMonth(1));
  todayBtn.addEventListener("click", () => selectDate(todayKey, false));

  categorySelect.addEventListener("change", () => {
    state.category = categorySelect.value;
    renderCalendar();
  });

  dateTypeSelect.addEventListener("change", () => {
    state.dateType = dateTypeSelect.value;
    renderCalendar();
  });

  bookmarkedOnlyCheckbox.addEventListener("change", () => {
    state.bookmarkedOnly = bookmarkedOnlyCheckbox.checked;
    renderCalendar();
  });

  calendarGrid.addEventListener("click", (event) => {
    if (event.target.closest("a.cal-pill")) {
      return;
    }
    const cell = event.target.closest(".cal-cell[data-date-key]");
    if (cell) {
      selectDate(cell.dataset.dateKey, true);
    }
  });

  calendarGrid.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") {
      return;
    }
    if (event.target.closest("a.cal-pill")) {
      return;
    }
    const cell = event.target.closest(".cal-cell[data-date-key]");
    if (cell) {
      event.preventDefault();
      selectDate(cell.dataset.dateKey, true);
    }
  });

  agendaPanel.addEventListener("click", (event) => {
    const jumpBtn = event.target.closest("button[data-jump-date]");
    if (jumpBtn) {
      selectDate(jumpBtn.dataset.jumpDate, false);
    }
  });

  window.addEventListener("sinergi:langchange", () => {
    if (isLoaded) {
      renderCalendar();
    } else if (lastLoadError !== null) {
      renderLoadError(lastLoadError);
    }
  });
}

async function init() {
  currentUser = await getCurrentUser();
  renderNavbar(currentUser, "calendar");

  if (currentUser && currentUser.role === "student") {
    bookmarkFilterWrap.classList.remove("hidden");
  }

  bindEvents();
  await loadData();
}

init();
