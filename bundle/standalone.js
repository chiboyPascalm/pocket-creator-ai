const $ = id => document.getElementById(id);
const DRAFTS_KEY = "pocket-creator:standalone-drafts:v1";
const CURRENT_KEY = "pocket-creator:standalone-current:v1";
const PLANNER_KEY = "pocket-creator:planner:v1";
const MAX_DRAFTS = 100;
const MAX_PLANNER_ITEMS = 100;
const templates = {
  social: "Opening hook:\n\nMain message:\n\nUseful detail or example:\n\nCall to action:\n\nHashtags:",
  caption: "Main message:\n\nSupporting detail:\n\nCall to action:",
  video: "VIDEO TITLE:\n\nHOOK (first 3 seconds):\n\nSCENE 1 — INTRODUCTION:\n\nSCENE 2 — MAIN POINT:\n\nSCENE 3 — EXAMPLE OR DEMONSTRATION:\n\nCLOSING AND CALL TO ACTION:",
  product: "PRODUCT OR SERVICE NAME:\n\nDESCRIPTION:\n\nCONFIRMED FEATURES:\n- \n- \n\nWHO IT IS FOR:\n\nHOW TO LEARN MORE OR ORDER:",
  announcement: "ANNOUNCEMENT TITLE:\n\nWHAT IS HAPPENING:\n\nIMPORTANT DETAILS:\n- Date:\n- Time:\n- Location or channel:\n\nWHAT PEOPLE SHOULD DO NEXT:",
  story: "WORKING TITLE:\n\nSETTING:\n\nMAIN CHARACTER:\n\nGOAL:\n\nCONFLICT OR CHALLENGE:\n\nKEY EVENTS:\n1. \n2. \n3. \n\nRESOLUTION:\n\nENDING:"
};
let drafts = readArray(DRAFTS_KEY, MAX_DRAFTS);
let planner = readArray(PLANNER_KEY, MAX_PLANNER_ITEMS);
let activeId = "";
let saveTimer = 0;

function readArray(key, limit) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(value) ? value.filter(Boolean).slice(0, limit) : [];
  } catch (error) {
    console.warn("Pocket Creator local data could not be read:", error);
    return [];
  }
}
function makeId() {
  return globalThis.crypto?.randomUUID?.() || (Date.now() + "-" + Math.random().toString(36).slice(2, 10));
}
function setStatus(id, message, state = "") {
  const node = $(id);
  if (!node) return;
  node.textContent = message;
  if (state) node.dataset.state = state;
  else delete node.dataset.state;
}
function editorValues() {
  return {
    title: $("studio-title").value.trim().slice(0, 120) || "Untitled document",
    category: $("studio-category").value,
    content: $("studio-editor").value.slice(0, 50000)
  };
}
function updateMetrics() {
  const content = $("studio-editor").value;
  const trimmed = content.trim();
  const words = trimmed ? trimmed.split(/\s+/u).length : 0;
  $("studio-word-count").textContent = String(words);
  $("studio-char-count").textContent = String(content.length);
  $("studio-read-time").textContent = String(words ? Math.ceil(words / 200) : 0);
}
function persistCurrent() {
  try {
    localStorage.setItem(CURRENT_KEY, JSON.stringify({...editorValues(), activeId, updatedAt: new Date().toISOString()}));
    return true;
  } catch (error) {
    setStatus("studio-status", "Local autosave failed. Export your work before leaving this page.", "error");
    console.error("Pocket Creator autosave failed:", error);
    return false;
  }
}
function saveDraft(options = {}) {
  const values = editorValues();
  if (!values.content.trim()) {
    setStatus("studio-status", "Write some content before saving a draft.", "error");
    $("studio-editor").focus();
    return false;
  }
  const now = new Date().toISOString();
  const existing = drafts.find(item => item.id === activeId);
  const entry = {
    id: existing?.id || makeId(), title: values.title, category: values.category,
    content: values.content, createdAt: existing?.createdAt || now, updatedAt: now
  };
  const next = [entry, ...drafts.filter(item => item.id !== entry.id)]
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, MAX_DRAFTS);
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    drafts = next;
    activeId = entry.id;
    persistCurrent();
    renderDrafts();
    setStatus("studio-status", options.quiet ? "Draft autosaved on this device." : "Draft saved on this device.", "success");
    return true;
  } catch (error) {
    setStatus("studio-status", "Could not save this draft. Export it as a text file to keep a copy.", "error");
    console.error("Pocket Creator draft save failed:", error);
    return false;
  }
}
function renderDrafts() {
  const root = $("studio-drafts");
  root.replaceChildren();
  if (!drafts.length) {
    const empty = document.createElement("div");
    empty.className = "studio-empty";
    empty.textContent = "Your standalone drafts will appear here.";
    root.append(empty);
    return;
  }
  drafts.forEach(item => {
    const row = document.createElement("div");
    row.className = "studio-item";
    const main = document.createElement("div");
    main.className = "studio-item-main";
    const title = document.createElement("div");
    title.className = "studio-item-title";
    title.textContent = item.title || "Untitled document";
    const meta = document.createElement("div");
    meta.className = "studio-item-meta";
    const date = item.updatedAt ? new Date(item.updatedAt) : null;
    meta.textContent = (item.category || "General") + " · " + (date && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : "Saved locally");
    main.append(title, meta);
    const actions = document.createElement("div");
    actions.className = "studio-item-actions";
    const open = document.createElement("button");
    open.type = "button"; open.className = "secondary"; open.textContent = "Open";
    open.addEventListener("click", () => openDraft(item.id));
    const remove = document.createElement("button");
    remove.type = "button"; remove.className = "secondary draft-delete"; remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteDraft(item.id));
    actions.append(open, remove);
    row.append(main, actions);
    root.append(row);
  });
}
function openDraft(id) {
  const item = drafts.find(draft => draft.id === id);
  if (!item) return;
  activeId = item.id;
  $("studio-title").value = item.title || "";
  $("studio-category").value = item.category || "General";
  $("studio-editor").value = item.content || "";
  updateMetrics();
  persistCurrent();
  setStatus("studio-status", "Opened " + (item.title || "Untitled document") + ".", "success");
  $("studio-editor").focus();
}
function deleteDraft(id) {
  const next = drafts.filter(item => item.id !== id);
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    drafts = next;
    if (activeId === id) {
      activeId = "";
      $("studio-title").value = "";
      $("studio-category").value = "General";
      $("studio-editor").value = "";
      updateMetrics();
      persistCurrent();
    }
    renderDrafts();
    setStatus("studio-status", "Draft deleted from this device.", "success");
  } catch (error) {
    setStatus("studio-status", "Could not delete this draft from local storage.", "error");
  }
}
function newDocument() {
  if ($("studio-editor").value.trim() && !saveDraft({quiet: true})) return;
  activeId = "";
  $("studio-title").value = "";
  $("studio-category").value = "General";
  $("studio-editor").value = "";
  $("studio-template").value = "";
  updateMetrics();
  persistCurrent();
  setStatus("studio-status", "New blank document ready.", "success");
  $("studio-title").focus();
}
function exportText() {
  const values = editorValues();
  if (!values.content.trim()) {
    setStatus("studio-status", "There is no content to export yet.", "error");
    return;
  }
  const safeName = values.title.replace(/[^\p{L}\p{N}_-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "pocket-creator-draft";
  const blob = new Blob([values.title + "\n" + "=".repeat(Math.min(values.title.length, 70)) + "\n\n" + values.content + "\n"], {type: "text/plain;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = safeName + ".txt";
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus("studio-status", "Text file exported.", "success");
}
function renderPlanner() {
  const root = $("planner-items");
  root.replaceChildren();
  if (!planner.length) {
    const empty = document.createElement("div");
    empty.className = "studio-empty";
    empty.textContent = "No planned content yet.";
    root.append(empty);
    return;
  }
  const sorted = [...planner].sort((a, b) => String(a.date || "9999").localeCompare(String(b.date || "9999")));
  sorted.forEach(item => {
    const row = document.createElement("div");
    row.className = "studio-item planner-item";
    const main = document.createElement("div");
    main.className = "studio-item-main";
    const date = document.createElement("div");
    date.className = "planner-date"; date.textContent = item.date || "No date";
    const title = document.createElement("div");
    title.className = "studio-item-title"; title.textContent = item.title;
    const meta = document.createElement("div");
    meta.className = "studio-item-meta"; meta.textContent = (item.status || "idea").replaceAll("-", " ");
    main.append(date, title, meta);
    const actions = document.createElement("div");
    actions.className = "studio-item-actions";
    const cycle = document.createElement("button");
    cycle.type = "button"; cycle.className = "secondary";
    cycle.textContent = item.status === "published" ? "Mark idea" : "Next status";
    cycle.addEventListener("click", () => cyclePlannerStatus(item.id));
    const remove = document.createElement("button");
    remove.type = "button"; remove.className = "secondary draft-delete"; remove.textContent = "Delete";
    remove.addEventListener("click", () => deletePlannerItem(item.id));
    actions.append(cycle, remove);
    row.append(main, actions);
    root.append(row);
  });
}
function persistPlanner(next) {
  try {
    localStorage.setItem(PLANNER_KEY, JSON.stringify(next));
    planner = next;
    renderPlanner();
    return true;
  } catch (error) {
    setStatus("planner-status-message", "Could not save planner data locally.", "error");
    return false;
  }
}
function addPlannerItem() {
  const title = $("planner-title").value.trim();
  if (!title) {
    setStatus("planner-status-message", "Enter a content idea or task first.", "error");
    $("planner-title").focus();
    return;
  }
  const next = [{
    id: makeId(), title: title.slice(0, 160), date: $("planner-date").value,
    status: $("planner-status").value, createdAt: new Date().toISOString()
  }, ...planner].slice(0, MAX_PLANNER_ITEMS);
  if (persistPlanner(next)) {
    $("planner-title").value = "";
    setStatus("planner-status-message", "Added to your local content planner.", "success");
  }
}
function cyclePlannerStatus(id) {
  const stages = ["idea", "drafting", "ready", "published"];
  const next = planner.map(item => item.id !== id ? item : ({
    ...item, status: stages[(stages.indexOf(item.status) + 1) % stages.length]
  }));
  persistPlanner(next);
}
function deletePlannerItem(id) {
  persistPlanner(planner.filter(item => item.id !== id));
  setStatus("planner-status-message", "Planner item deleted.", "success");
}
function initStandaloneWorkspace() {
  $("studio-editor").addEventListener("input", () => {
    updateMetrics(); persistCurrent(); clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if (activeId) saveDraft({quiet: true}); }, 700);
  });
  $("studio-title").addEventListener("input", () => {
    persistCurrent(); clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { if (activeId) saveDraft({quiet: true}); }, 700);
  });
  $("studio-category").addEventListener("change", persistCurrent);
  $("studio-template").addEventListener("change", event => {
    const template = templates[event.target.value];
    if (!template) return;
    if ($("studio-editor").value.trim() && !window.confirm("Replace the current editor content with this template? Save the current draft first if you need it.")) {
      event.target.value = "";
      return;
    }
    $("studio-editor").value = template;
    if (!$("studio-title").value.trim()) $("studio-title").value = event.target.options[event.target.selectedIndex].text + " draft";
    activeId = "";
    updateMetrics(); persistCurrent();
    setStatus("studio-status", "Template inserted. Edit it and save your draft.", "success");
  });
  $("studio-new").addEventListener("click", newDocument);
  $("studio-save").addEventListener("click", () => saveDraft());
  $("studio-export").addEventListener("click", exportText);
  $("studio-clean").addEventListener("click", () => {
    $("studio-editor").value = $("studio-editor").value.split("\n")
      .map(line => line.replace(/[ \t]+/g, " ").trim()).join("\n")
      .replace(/\n{3,}/g, "\n\n").trim();
    updateMetrics(); persistCurrent();
    setStatus("studio-status", "Extra spaces cleaned. Review the result and save when ready.", "success");
  });
  $("studio-delete").addEventListener("click", () => {
    if (activeId) deleteDraft(activeId);
    else {
      $("studio-title").value = ""; $("studio-editor").value = "";
      updateMetrics(); persistCurrent();
      setStatus("studio-status", "Unsaved editor content cleared.", "success");
    }
  });
  $("planner-add").addEventListener("click", addPlannerItem);
  $("planner-title").addEventListener("keydown", event => { if (event.key === "Enter") addPlannerItem(); });
  try {
    const current = JSON.parse(localStorage.getItem(CURRENT_KEY) || "null");
    if (current && typeof current === "object") {
      $("studio-title").value = current.title || "";
      $("studio-category").value = current.category || "General";
      $("studio-editor").value = typeof current.content === "string" ? current.content : "";
      activeId = typeof current.activeId === "string" ? current.activeId : "";
    }
  } catch (error) {
    console.warn("Standalone workspace state could not be restored:", error);
  }
  updateMetrics(); renderDrafts(); renderPlanner();
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStandaloneWorkspace, {once: true});
} else {
  initStandaloneWorkspace();
}
