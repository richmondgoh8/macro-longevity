import { BASELINE_KEY, A1C_HISTORY_KEY, SG_MARKERS } from "./data/screening.js?v=4";
import { BANDS, BP_BANDS } from "./data/thresholds.js?v=1";

const form = document.querySelector("#results-form");
const fields = form.querySelector("[data-results]");
const saveStatus = form.querySelector("[data-save-status]");
const clearButton = document.querySelector("[data-clear-results]");
const clearConfirm = document.querySelector("[data-clear-confirm]");
const exportStatus = document.querySelector("[data-export-status]");
const undoButton = document.querySelector("[data-clear-undo]");

function setSaveStatus(text, state) {
  saveStatus.textContent = text;
  if (state) saveStatus.dataset.state = state;
  else delete saveStatus.dataset.state;
}

function objectOrEmpty(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function readState() {
  const raw = localStorage.getItem(BASELINE_KEY);
  const state = objectOrEmpty(JSON.parse(raw));
  return { ...state, values: objectOrEmpty(state.values), units: objectOrEmpty(state.units) };
}

let baseline = { values: {}, units: {} };
try {
  baseline = readState();
} catch {
  setSaveStatus("Could not load results. Try the full archive.", "error");
}

function parseReading(raw) {
  const text = String(raw ?? "").trim();
  const match = /^(<=|>=|[<>≤≥])?\s*(\d+(?:[.,]\d+)?|[.,]\d+)/.exec(text);
  if (!match) return null;
  const number = Number(match[2].replace(",", "."));
  return Number.isFinite(number) ? number : null;
}

/* A value outside the plausible range for the selected unit but inside the
   other report unit's range is almost always a unit mix-up. */
const UNIT_SWITCH = {
  glucose: {
    "mmol/L": (value) => value >= 40 && "mg/dL",
    "mg/dL": (value) => value <= 35 && "mmol/L",
  },
  hba1c: {
    "%": (value) => value >= 20 && "mmol/mol",
    "mmol/mol": (value) => value <= 20 && "%",
  },
  ldl: {
    "mmol/L": (value) => value >= 40 && "mg/dL",
    "mg/dL": (value) => value <= 15 && "mmol/L",
  },
  tg: {
    "mmol/L": (value) => value >= 40 && "mg/dL",
    "mg/dL": (value) => value <= 20 && "mmol/L",
  },
  apob: {
    "g/L": (value) => value >= 10 && "mg/dL",
    "mg/dL": (value) => value <= 3 && "g/L",
  },
};

/* Orientation bands, not diagnosis. The first number is the top of optimal;
   the second is the top of borderline. Generated from benchmarks.json so the
   board and the tracker cannot drift apart. */
function statusFor(row) {
  const raw = row.input.value.trim();
  if (!raw) return null;
  if (row.id === "bp") {
    const parts = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(raw);
    if (!parts) return null;
    const systolic = Number(parts[1]);
    const diastolic = Number(parts[2]);
    if (systolic < BP_BANDS.systolic[0] && diastolic < BP_BANDS.diastolic[0])
      return ["Optimal", "optimal"];
    if (systolic < BP_BANDS.systolic[1] && diastolic < BP_BANDS.diastolic[1])
      return ["Borderline", "borderline"];
    return ["Elevated", "elevated"];
  }
  const value = parseReading(raw);
  const unit = row.select?.value ?? row.units[0];
  const band = BANDS[row.id]?.[unit];
  if (value === null || !band) return null;
  if (value < band[0]) return ["Optimal", "optimal"];
  if (value < band[1]) return ["Borderline", "borderline"];
  return ["Elevated", "elevated"];
}

function renderStatus(row) {
  const result = statusFor(row);
  row.status.hidden = !result;
  row.status.textContent = result?.[0] ?? "";
  if (result) row.status.dataset.tone = result[1];
  else delete row.status.dataset.tone;
}

function mismatchFor(row) {
  if (!row.select) return null;
  const value = parseReading(row.input.value);
  if (value === null) return null;
  const alternate = UNIT_SWITCH[row.id]?.[row.select.value]?.(value);
  return alternate && row.units.includes(alternate) ? alternate : null;
}

function renderWarning(row) {
  const alternate = mismatchFor(row);
  row.warning.hidden = !alternate;
  if (!alternate) {
    row.warning.querySelector("button")?.remove();
    return;
  }
  row.warningText.textContent = `${row.input.value.trim()} looks like ${alternate} rather than ${row.select.value}. Check the unit on your report.`;
  let button = row.warning.querySelector("button");
  if (!button) {
    button = document.createElement("button");
    button.type = "button";
    button.className = "button unit-switch";
    button.dataset.unitSwitch = "";
    button.addEventListener("click", () => {
      row.select.value = button.dataset.unit;
      renderWarning(row);
      renderStatus(row);
      row.input.focus();
    });
    row.warning.append(button);
  }
  button.textContent = `Switch to ${alternate}`;
  button.dataset.unit = alternate;
}

const rows = SG_MARKERS.map(({ id, label, units, example, hint }) => {
  const row = document.createElement("div");
  row.className = "result-field";
  // Field ids are namespaced: the tracker shares one document with the book,
  // where "glucose" and "lpa" are already section headings.
  const field = `result-${id}`;
  // Only source-controlled marker definitions enter the HTML template.
  row.innerHTML = `
    <div class="result-head">
      <label for="${field}">${label}</label>
      <span class="status-pill" data-status hidden></span>
    </div>
    <div class="reading-controls">
      <input id="${field}" type="text" inputmode="${id === "bp" ? "text" : "decimal"}" placeholder="e.g. ${example}"
        aria-describedby="${field}-context ${field}-error ${field}-unit-warning" autocomplete="off">
      ${
        units.length > 1
          ? `<label class="visually-hidden" for="${field}-unit">${label} report unit</label><select id="${field}-unit"></select>`
          : `<span class="fixed-unit" id="${field}-unit">${units[0]}</span>`
      }
    </div>
    <p class="hint" id="${field}-context">${hint}</p>
    <p class="unit-warning" id="${field}-unit-warning" role="status" hidden>
      <span data-warning-text></span>
    </p>
    <p class="field-error" id="${field}-error" hidden></p>`;
  const input = row.querySelector("input");
  const select = row.querySelector("select");
  const status = row.querySelector("[data-status]");
  const warning = row.querySelector(".unit-warning");
  const warningText = warning.querySelector("[data-warning-text]");
  const error = row.querySelector(".field-error");
  input.value = baseline.values[id] ?? "";
  if (select) {
    const unit = typeof baseline.units[id] === "string" ? baseline.units[id] : units[0];
    const options = new Set([...units, unit]);
    for (const option of options) select.add(new Option(option, option));
    select.value = unit;
  } else {
    input.setAttribute("aria-describedby", `${field}-unit ${field}-context ${field}-error`);
  }
  fields.append(row);
  return {
    id,
    input,
    select,
    units,
    status,
    warning,
    warningText,
    error,
    value: input.value,
    unit: select?.value,
  };
});

function showFieldError(row, message) {
  row.error.textContent = message;
  row.error.hidden = !message;
  if (message) row.input.setAttribute("aria-invalid", "true");
  else row.input.removeAttribute("aria-invalid");
}

function validate(id, value) {
  if (!value) return "";
  if (id === "bp") {
    const parts = /^(\d{2,3})\s*\/\s*(\d{2,3})$/.exec(value);
    if (parts && Number(parts[1]) > Number(parts[2]) && Number(parts[2]) > 0) return "";
    return "Enter systolic/diastolic, for example 122/78.";
  }
  const reportValue = /^(<=|>=|[<>≤≥])?\s*(\d+(?:[.,]\d+)?|[.,]\d+)$/.exec(value);
  if (reportValue && (!reportValue[1] || id !== "waist")) {
    const number = Number(reportValue[2].replace(",", "."));
    if (Number.isFinite(number) && (number > 0 || id === "lpa")) return "";
  }
  return "Enter a number as shown on your report.";
}

function changedRows() {
  return rows.filter(
    (row) => row.input.value.trim() !== row.value.trim() || row.select?.value !== row.unit,
  );
}

function warnAboutUnsavedChanges(event) {
  event.preventDefault();
  event.returnValue = true;
}

for (const row of rows) {
  row.input.addEventListener("input", () => {
    renderWarning(row);
    row.status.hidden = true;
    if (row.input.hasAttribute("aria-invalid"))
      showFieldError(row, validate(row.id, row.input.value.trim()));
  });
  row.select?.addEventListener("change", () => {
    renderWarning(row);
    row.status.hidden = true;
  });
}

form.addEventListener("input", () => {
  if (changedRows().length) {
    window.addEventListener("beforeunload", warnAboutUnsavedChanges);
    setSaveStatus("Unsaved changes.");
  } else {
    window.removeEventListener("beforeunload", warnAboutUnsavedChanges);
    setSaveStatus("");
  }
});

function saveResults() {
  const changed = changedRows();
  let firstError;
  for (const row of changed) {
    const error =
      row.input.value.trim() !== row.value.trim() ? validate(row.id, row.input.value.trim()) : "";
    showFieldError(row, error);
    if (error) firstError ??= row.input;
  }
  if (firstError) {
    firstError.focus();
    setSaveStatus("Check the highlighted result.", "error");
    return;
  }
  if (!changed.length) {
    if (saveStatus.textContent.startsWith("Could not load")) return;
    setSaveStatus("No changes to save.");
    return;
  }

  try {
    const state = readState();
    if (
      changed.some(
        ({ id, value, unit, select }) =>
          String(state.values[id] ?? "").trim() !== value.trim() ||
          (select &&
            (typeof state.units[id] === "string" ? state.units[id] : select.options[0].value) !==
              unit),
      )
    ) {
      setSaveStatus("A result changed in another tab. Copy your draft before reloading.", "error");
      return;
    }
    for (const { id, input, value, select } of changed) {
      const next = input.value.trim();
      if (next !== value.trim()) {
        if (next) state.values[id] = next;
        else delete state.values[id];
      }
      if (select) state.units[id] = select.value;
    }
    localStorage.setItem(BASELINE_KEY, JSON.stringify(state));
    baseline = state;
    for (const row of changed) {
      row.value = row.input.value;
      row.unit = row.select?.value;
    }
    for (const row of rows) renderStatus(row);
    window.removeEventListener("beforeunload", warnAboutUnsavedChanges);
    setSaveStatus("Results saved on this device.", "saved");
  } catch {
    setSaveStatus("Could not save results. Your edits are still here.", "error");
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (navigator.locks) navigator.locks.request(BASELINE_KEY, saveResults);
  else saveResults();
});

const downloads = document.querySelector("[data-download]");
downloads.addEventListener("click", async ({ target }) => {
  if (!target.dataset.export) return;
  try {
    const { downloadRecords } = await import("./export.js?v=5");
    downloadRecords(target.dataset.export);
    exportStatus.textContent = "Download requested.";
  } catch {
    exportStatus.textContent = "Could not download your data. Check browser storage.";
  }
});

let undoSnapshot = null;
let undoTimer = 0;

function clearUndo() {
  undoSnapshot = null;
  clearTimeout(undoTimer);
  if (undoButton) undoButton.hidden = true;
}

clearButton?.addEventListener("click", () => {
  clearConfirm.hidden = false;
  clearButton.hidden = true;
  clearConfirm.querySelector("[data-clear-cancel]").focus();
});

clearConfirm?.addEventListener("click", ({ target }) => {
  if (target.closest("[data-clear-cancel]")) {
    clearConfirm.hidden = true;
    clearButton.hidden = false;
    clearButton.focus();
    return;
  }
  if (!target.closest("[data-clear-yes]")) return;
  undoSnapshot = {
    baseline: localStorage.getItem(BASELINE_KEY),
    history: localStorage.getItem(A1C_HISTORY_KEY),
  };
  try {
    localStorage.removeItem(BASELINE_KEY);
    localStorage.removeItem(A1C_HISTORY_KEY);
    baseline = { values: {}, units: {} };
    for (const row of rows) {
      row.input.value = "";
      row.value = "";
      if (row.select) {
        row.select.value = row.units[0];
        row.unit = row.units[0];
      }
      row.status.hidden = true;
      row.warning.hidden = true;
      showFieldError(row, "");
    }
    document.querySelectorAll("[data-history-results] li").forEach((item) => item.remove());
    const charts = document.querySelector("[data-history-charts]");
    if (charts) charts.hidden = true;
    document.querySelectorAll(".history-chart-grid > *").forEach((item) => item.remove());
    const historyStatus = document.querySelector("[data-history-status]");
    if (historyStatus) historyStatus.textContent = "No dated results yet.";
    exportStatus.textContent = "Saved data cleared from this browser.";
    clearConfirm.hidden = true;
    clearButton.hidden = false;
    clearButton.focus();
    if (undoButton && (undoSnapshot.baseline !== null || undoSnapshot.history !== null)) {
      undoButton.hidden = false;
      clearTimeout(undoTimer);
      undoTimer = setTimeout(clearUndo, 10_000);
    }
  } catch {
    exportStatus.textContent = "Could not clear saved data. Check browser storage.";
  }
});

undoButton?.addEventListener("click", () => {
  if (!undoSnapshot) return;
  try {
    if (undoSnapshot.baseline === null) localStorage.removeItem(BASELINE_KEY);
    else localStorage.setItem(BASELINE_KEY, undoSnapshot.baseline);
    if (undoSnapshot.history === null) localStorage.removeItem(A1C_HISTORY_KEY);
    else localStorage.setItem(A1C_HISTORY_KEY, undoSnapshot.history);
  } catch {
    exportStatus.textContent = "Could not restore saved data.";
    clearUndo();
    return;
  }
  clearUndo();
  // The form and the dated log both render from storage, so reload the section
  // once rather than keeping two render paths in step.
  location.reload();
});

form.hidden = false;
downloads.hidden = false;
for (const row of rows) {
  if (row.value.trim()) {
    renderStatus(row);
    renderWarning(row);
  }
}

/* The dated log loads when it scrolls into view or is touched, so the route
   stays inside its script budget while the form itself is always visible. */
const history = document.querySelector("[data-history]");
if (history) {
  const historyForm = history.querySelector("form");
  let loading;
  const loadHistory = () => (loading ??= import("./a1c-history.js?v=6"));
  history.addEventListener("focusin", () => loadHistory().catch(() => {}), { once: true });
  historyForm?.addEventListener("submit", (event) => {
    if (loading) return;
    event.preventDefault();
    loadHistory()
      .then(() => historyForm.requestSubmit())
      .catch(() => {
        history.querySelector("[role=status]").textContent =
          "Could not load the saved log. Reload to retry.";
      });
  });
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        loadHistory().catch(() => {});
      },
      { threshold: 0 },
    );
    observer.observe(history);
  }
}
