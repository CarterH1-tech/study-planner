/*
 * Study Planner — final project MVP (Team #1383)
 *
 * Takes assignments (name, course, deadline, estimated hours) and builds a
 * day-by-day study plan that works backward from each deadline, warning
 * when a week looks overloaded.
 *
 * All state lives in localStorage, so the plan survives a refresh.
 */

"use strict";

const STORAGE_KEY = "study-planner-v1";

const DEFAULT_SETTINGS = {
  weeklyCapHours: 20, // warn when a week's planned hours exceed this
  bufferDays: 1,      // keep this many days free before each deadline
};

let state = loadState();

/* ---------- state and persistence ---------- */

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings || {}) },
      };
    }
  } catch (err) {
    console.warn("Study Planner: could not load saved plan, starting fresh.", err);
  }
  return { assignments: [], settings: { ...DEFAULT_SETTINGS } };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/* ---------- date helpers (local time, normalized to midnight) ---------- */

function startOfToday() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function parseDateInput(value) {
  // <input type="date"> gives us YYYY-MM-DD; build a local-midnight Date.
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function keyToDate(key) {
  return parseDateInput(key);
}

function addDays(date, n) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
}

function daysInclusive(from, to) {
  return Math.round((to - from) / 86400000) + 1;
}

// Monday of the week containing `date`.
function weekStart(date) {
  const diff = (date.getDay() + 6) % 7; // Sun=0 -> 6, Mon=1 -> 0
  return addDays(date, -diff);
}

const DATE_FMT = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  month: "short",
  day: "numeric",
});

function formatDate(date) {
  return DATE_FMT.format(date);
}

function fmtHours(hours) {
  return String(Math.round(hours * 10) / 10);
}

/* ---------- scheduling ---------- */

/*
 * Backward scheduling:
 * For every assignment we walk backward from its deadline (minus the
 * configured buffer days) toward today, spreading the estimated hours
 * evenly over the days we are allowed to work on it. Then we check each
 * Monday-start week against the weekly cap and collect warnings.
 */
function buildSchedule() {
  const today = startOfToday();
  const warnings = [];
  const byDay = new Map(); // dateKey -> { total: number, items: [{name, hours}] }

  const sorted = state.assignments.slice().sort((a, b) =>
    a.deadline.localeCompare(b.deadline)
  );

  for (const a of sorted) {
    const deadline = parseDateInput(a.deadline);

    if (deadline < today) {
      warnings.push(`"${a.name}" is past its deadline (${formatDate(deadline)}).`);
      continue;
    }

    // Last day we are willing to work on this assignment: the buffer days
    // before its deadline, but never earlier than today.
    let lastDay = addDays(deadline, -state.settings.bufferDays);
    if (lastDay < today) lastDay = deadline;

    const nDays = daysInclusive(today, lastDay);
    if (nDays < 1) continue;

    if (nDays < 3) {
      warnings.push(
        `"${a.name}" has only ${nDays} day${nDays === 1 ? "" : "s"} of room before its deadline.`
      );
    }

    const perDay = a.hours / nDays;
    // Walk backward from lastDay toward today so the plan is anchored to
    // the deadline instead of cramming everything at the end.
    for (let day = lastDay; day >= today; day = addDays(day, -1)) {
      const key = dateKey(day);
      if (!byDay.has(key)) byDay.set(key, { total: 0, items: [] });
      const slot = byDay.get(key);
      slot.total += perDay;
      slot.items.push({ name: a.name, hours: perDay });
    }
  }

  // Weekly overload check (weeks start on Monday).
  const weekly = new Map(); // weekKey -> total hours
  for (const [key, slot] of byDay) {
    const wkKey = dateKey(weekStart(keyToDate(key)));
    weekly.set(wkKey, (weekly.get(wkKey) || 0) + slot.total);
  }
  for (const wkKey of [...weekly.keys()].sort()) {
    const total = weekly.get(wkKey);
    if (total > state.settings.weeklyCapHours) {
      warnings.push(
        `Week of ${formatDate(keyToDate(wkKey))} looks overloaded: ` +
          `${fmtHours(total)} h planned, but the weekly cap is ${fmtHours(state.settings.weeklyCapHours)} h.`
      );
    }
  }

  return { byDay, warnings };
}

/* ---------- rendering ---------- */

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderAssignments() {
  const list = document.getElementById("assignment-list");
  list.replaceChildren();

  if (state.assignments.length === 0) {
    list.append(el("li", "empty", "No assignments yet — add one above."));
    return;
  }

  const sorted = state.assignments.slice().sort((a, b) =>
    a.deadline.localeCompare(b.deadline)
  );

  for (const a of sorted) {
    const li = el("li");
    li.append(el("strong", null, a.name));
    if (a.course) li.append(el("span", "meta", a.course));
    li.append(
      el("span", "meta", `due ${formatDate(parseDateInput(a.deadline))} · ${fmtHours(a.hours)} h`)
    );
    li.append(el("span", "grow"));
    const remove = el("button", "remove", "Remove");
    remove.type = "button";
    remove.addEventListener("click", () => {
      state.assignments = state.assignments.filter((x) => x.id !== a.id);
      saveState();
      renderAll();
    });
    li.append(remove);
    list.append(li);
  }
}

function renderWarnings(warnings) {
  const list = document.getElementById("warnings");
  list.replaceChildren();
  if (warnings.length === 0) {
    list.append(el("li", "none", "No warnings — the plan looks manageable."));
    return;
  }
  for (const w of warnings) list.append(el("li", null, w));
}

function renderSchedule(byDay) {
  const holder = document.getElementById("schedule");
  holder.replaceChildren();

  if (byDay.size === 0) {
    holder.append(el("p", "empty", "Add assignments to see a day-by-day plan."));
    return;
  }

  const todayKey = dateKey(startOfToday());
  const keys = [...byDay.keys()].sort();

  const table = el("table");
  const thead = el("thead");
  const headRow = el("tr");
  for (const label of ["Date", "Planned", "Work"]) {
    headRow.append(el("th", null, label));
  }
  thead.append(headRow);
  table.append(thead);

  const tbody = el("tbody");
  for (const key of keys) {
    const slot = byDay.get(key);
    const row = el("tr");
    if (key === todayKey) row.className = "today";
    row.append(el("td", null, formatDate(keyToDate(key))));
    row.append(el("td", "hours", `${fmtHours(slot.total)} h`));
    const workCell = el("td");
    for (const item of slot.items) {
      workCell.append(el("span", "chip", `${item.name} — ${fmtHours(item.hours)} h`));
    }
    row.append(workCell);
    tbody.append(row);
  }
  table.append(tbody);
  holder.append(table);
}

function renderAll() {
  const { byDay, warnings } = buildSchedule();
  renderAssignments();
  renderWarnings(warnings);
  renderSchedule(byDay);
}

/* ---------- events ---------- */

function init() {
  const deadlineInput = document.getElementById("f-deadline");
  deadlineInput.min = dateKey(startOfToday());

  const capInput = document.getElementById("s-cap");
  const bufferInput = document.getElementById("s-buffer");
  capInput.value = state.settings.weeklyCapHours;
  bufferInput.value = state.settings.bufferDays;

  document
    .getElementById("assignment-form")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      const name = document.getElementById("f-name").value.trim();
      const course = document.getElementById("f-course").value.trim();
      const deadline = deadlineInput.value;
      const hours = Number(document.getElementById("f-hours").value);
      if (!name || !deadline || !(hours > 0)) return;

      state.assignments.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        course,
        deadline,
        hours,
      });
      saveState();
      event.target.reset();
      document.getElementById("f-hours").value = "2";
      renderAll();
    });

  document
    .getElementById("settings-form")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      state.settings.weeklyCapHours = Math.max(
        1,
        Number(capInput.value) || DEFAULT_SETTINGS.weeklyCapHours
      );
      state.settings.bufferDays = Math.max(0, Number(bufferInput.value) || 0);
      saveState();
      renderAll();
    });

  renderAll();
}

document.addEventListener("DOMContentLoaded", init);
