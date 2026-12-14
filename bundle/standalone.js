const $ = id => document.getElementById(id);
const DRAFTS_KEY = "pocket-creator:standalone-drafts:v1";
const CURRENT_KEY = "pocket-creator:standalone-current:v1";
const PLANNER_KEY = "pocket-creator:planner:v1";
const CUSTOM_TEMPLATES_KEY = "pocket-creator:custom-templates:v1";
const MAX_CUSTOM_TEMPLATES = 30;
let customTemplates = readArray(CUSTOM_TEMPLATES_KEY, MAX_CUSTOM_TEMPLATES);
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedCalendarDate = "";
const MAX_DRAFTS = 100;
const MAX_PLANNER_ITEMS = 100;
const MAX_LIBRARY_IMAGES = 40;
const MAX_IMAGE_BYTES = 1500000;
const MAX_LIBRARY_BYTES = 10 * 1024 * 1024;
const IMAGE_DB_NAME = "pocket-creator-image-library";
const LAST_BACKUP_KEY = "pocket-creator:last-workspace-backup:v1";
const IMAGE_STORE_NAME = "images";
let imageDbPromise = null;
let previewImageUrls = [];
let galleryImageUrls = [];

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
    folder: $("studio-folder").value.trim().slice(0, 60),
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
    id: existing?.id || makeId(), title: values.title, category: values.category, folder: values.folder,
    content: values.content, createdAt: existing?.createdAt || now, updatedAt: now
  };
  const next = [entry, ...drafts.filter(item => item.id !== entry.id)]
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, MAX_DRAFTS);
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    drafts = next;
    activeId = entry.id;
    const currentSaved = persistCurrent();
    renderDrafts();
    setStatus("studio-status", !currentSaved
      ? "Draft saved, but the current editor snapshot could not be autosaved. Export a workspace backup before leaving."
      : (options.quiet ? "Draft autosaved on this device." : "Draft saved on this device."),
      currentSaved ? "success" : "error");
    return true;
  } catch (error) {
    setStatus("studio-status", "Could not save this draft. Export it as a text file to keep a copy.", "error");
    console.error("Pocket Creator draft save failed:", error);
    return false;
  }
}
function formatStorageBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "Unknown";
  if (bytes < 1024) return bytes + " B";
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024, unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit++; }
  return value.toFixed(value >= 10 ? 0 : 1) + " " + units[unit];
}
async function refreshStorageHealth() {
  const node = $("studio-storage-health");
  const backupNode = $("studio-last-backup");
  if (backupNode) {
    let lastBackup = "";
    try { lastBackup = localStorage.getItem(LAST_BACKUP_KEY) || ""; } catch (error) {}
    const date = lastBackup ? new Date(lastBackup) : null;
    backupNode.textContent = "Last workspace backup: " + (date && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : "Not recorded on this device");
  }
  if (!node) return;
  const storage = navigator.storage;
  if (!storage || typeof storage.estimate !== "function") {
    node.textContent = "This browser does not expose storage quota details. Keep regular JSON workspace backups.";
    return;
  }
  try {
    const estimate = await storage.estimate();
    const used = Number(estimate.usage), quota = Number(estimate.quota);
    const ratio = quota > 0 && Number.isFinite(used) ? used / quota : 0;
    let message = Number.isFinite(used) ? "Browser storage used: " + formatStorageBytes(used) : "Browser storage usage is unavailable.";
    if (quota > 0) message += " of " + formatStorageBytes(quota) + ".";
    else message += " Keep regular JSON workspace backups.";
    if (ratio >= 0.8) message += " Storage is getting full; export a backup and remove unneeded data.";
    if (typeof storage.persisted === "function") {
      const persistent = await storage.persisted();
      message += persistent ? " Persistent storage is enabled." : " Browser storage may be cleared under device storage pressure.";
    }
    node.textContent = message;
  } catch (error) {
    node.textContent = "Storage details could not be checked. Keep regular JSON workspace backups.";
  }
}
async function requestPersistentWorkspaceStorage() {
  const storage = navigator.storage;
  const node = $("studio-storage-health");
  if (!storage || typeof storage.persist !== "function") {
    if (node) node.textContent = "This browser does not support persistent-storage requests. Export regular JSON backups.";
    return;
  }
  try {
    const granted = await storage.persist();
    if (node) node.textContent = granted
      ? "The browser granted persistent storage. Continue keeping external workspace backups."
      : "The browser did not grant persistent storage. Your workspace still uses browser-managed local storage; export regular backups.";
    await refreshStorageHealth();
  } catch (error) {
    if (node) node.textContent = "The browser could not change storage protection. Export regular JSON backups.";
  }
}
function renderWorkspaceDashboard() {
 const set=(id,value)=>{const node=$(id);if(node)node.textContent=String(value);};
 set("dashboard-draft-count",drafts.length);
 set("dashboard-project-count",new Set(drafts.map(item=>String(item.folder||"").trim()).filter(Boolean)).size);
 set("dashboard-planner-count",planner.length);
 set("dashboard-ready-count",planner.filter(item=>["ready","published"].includes(item.status)).length);
 const recent=$("dashboard-recent-drafts");
 if(recent){recent.replaceChildren();const sorted=[...drafts].sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||""))).slice(0,4);
  if(!sorted.length){const e=document.createElement("span");e.className="studio-empty";e.textContent="No saved documents yet.";recent.append(e);}
  sorted.forEach(item=>{const row=document.createElement("div");row.className="studio-dashboard-row";const title=document.createElement("strong");title.textContent=item.title||"Untitled document";const meta=document.createElement("div");meta.className="studio-item-meta";meta.textContent=item.folder||item.category||"General";const open=document.createElement("button");open.type="button";open.className="secondary";open.textContent="Open document";open.addEventListener("click",()=>{openDraft(item.id);$("standalone-workspace").scrollIntoView({behavior:"smooth"});});row.append(title,meta,open);recent.append(row);});
 }
 const progress=$("dashboard-progress");
 if(progress){progress.replaceChildren();["idea","drafting","ready","published"].forEach(status=>{const row=document.createElement("div");row.className="studio-dashboard-row";const label=document.createElement("strong");label.textContent=status[0].toUpperCase()+status.slice(1);const count=document.createElement("span");count.textContent=" · "+planner.filter(item=>item.status===status).length;row.append(label,count);progress.append(row);});}
 const storage=$("dashboard-storage");if(storage)storage.textContent="Drafts and planner stay in this browser. Images are stored separately in this device's IndexedDB library.";
}
function renderDrafts() {
  const root = $("studio-drafts");
  root.replaceChildren();
  renderWorkspaceDashboard();
  if (!drafts.length) {
    const empty = document.createElement("div");
    empty.className = "studio-empty";
    empty.textContent = "Your standalone drafts will appear here.";
    root.append(empty);
    return;
  }
  const search = $("studio-search").value.trim().toLocaleLowerCase();
  const folderFilter = $("studio-folder-filter").value;
  const visibleDrafts = drafts.filter(item => {
    const haystack = [item.title, item.content, item.category, item.folder].join(" ").toLocaleLowerCase();
    return (!search || haystack.includes(search)) && (!folderFilter || (item.folder || "") === folderFilter);
  });
  if (!visibleDrafts.length) { const empty=document.createElement("div"); empty.className="studio-empty"; empty.textContent=drafts.length?"No drafts match this search or folder.":"Your standalone drafts will appear here."; root.append(empty); renderFolderFilter(); return; }
  visibleDrafts.forEach(item => {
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
    meta.textContent = (item.category || "General") + (item.folder ? " · " + item.folder : "") + " · " + (date && !Number.isNaN(date.valueOf()) ? date.toLocaleString() : "Saved locally");
    main.append(title, meta);
    const actions = document.createElement("div");
    actions.className = "studio-item-actions";
    const open = document.createElement("button");
    open.type = "button"; open.className = "secondary"; open.textContent = "Open";
    open.addEventListener("click", () => openDraft(item.id));
    const duplicate = document.createElement("button");
    duplicate.type = "button"; duplicate.className = "secondary"; duplicate.textContent = "Duplicate";
    duplicate.addEventListener("click", () => duplicateDraft(item.id));
    const remove = document.createElement("button");
    remove.type = "button"; remove.className = "secondary draft-delete"; remove.textContent = "Delete";
    remove.addEventListener("click", () => deleteDraft(item.id));
    actions.append(open, duplicate, remove);
    row.append(main, actions);
    root.append(row);
  });
  renderFolderFilter();
}
function renderFolderFilter() {
 const select=$("studio-folder-filter"), current=select.value;
 const folders=[...new Set(drafts.map(item=>(item.folder||"").trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
 select.replaceChildren(new Option("All folders","")); folders.forEach(folder=>select.add(new Option(folder,folder)));
 select.value=folders.includes(current)?current:"";
}
function openDraft(id) {
  const item = drafts.find(draft => draft.id === id);
  if (!item) return;
  activeId = item.id;
  $("studio-title").value = item.title || "";
  $("studio-category").value = item.category || "General";
  $("studio-folder").value = item.folder || "";
  $("studio-editor").value = item.content || "";
  updateMetrics();
  persistCurrent();
  setStatus("studio-status", "Opened " + (item.title || "Untitled document") + ".", "success");
  $("studio-editor").focus();
}
function duplicateDraft(id) {
  const source = drafts.find(item => item.id === id);
  if (!source) return;
  if (drafts.length >= MAX_DRAFTS) {
    setStatus("studio-status", "Draft limit reached. Delete an older draft before duplicating.", "error");
    return;
  }
  const now = new Date().toISOString();
  const copy = {...source, id: makeId(), title: ((source.title || "Untitled document") + " (copy)").slice(0, 120), createdAt: now, updatedAt: now};
  const next = [copy, ...drafts];
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(next));
    drafts = next;
    renderDrafts();
    openDraft(copy.id);
    setStatus("studio-status", "A separate copy was created and opened.", "success");
  } catch (error) {
    setStatus("studio-status", "Could not duplicate this draft. Check available device storage.", "error");
  }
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
      $("studio-folder").value = "";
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
  $("studio-folder").value = "";
  $("studio-editor").value = "";
  $("studio-template").value = "";
  updateMetrics();
  persistCurrent();
  setStatus("studio-status", "New blank document ready.", "success");
  $("studio-title").focus();
}
function openImageDatabase() {
  if (!("indexedDB" in window)) return Promise.reject(new Error("This browser does not support local image storage."));
  if (!imageDbPromise) imageDbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(IMAGE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IMAGE_STORE_NAME)) db.createObjectStore(IMAGE_STORE_NAME, {keyPath: "id"});
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open the image library."));
  });
  return imageDbPromise;
}
async function imageLibraryList() {
  const db = await openImageDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(IMAGE_STORE_NAME, "readonly").objectStore(IMAGE_STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error || new Error("Could not read image library."));
  });
}
async function imageLibraryPut(record) {
  const db = await openImageDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IMAGE_STORE_NAME, "readwrite");
    tx.objectStore(IMAGE_STORE_NAME).put(record);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error("Could not save image."));
    tx.onabort = () => reject(tx.error || new Error("Image save was cancelled."));
  });
}
async function imageLibraryReplace(records) {
  const db = await openImageDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IMAGE_STORE_NAME, "readwrite");
    const store = tx.objectStore(IMAGE_STORE_NAME);
    store.clear();
    records.forEach(record => store.put(record));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error("Could not restore image library."));
    tx.onabort = () => reject(tx.error || new Error("Image restore was cancelled."));
  });
}
async function imageLibraryDelete(id) {
  const db = await openImageDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IMAGE_STORE_NAME, "readwrite");
    tx.objectStore(IMAGE_STORE_NAME).delete(id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error || new Error("Could not remove image."));
  });
}
function imageFileToBlob(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { reject(new Error("Use a JPG, PNG or WebP image.")); return; }
    if (typeof createImageBitmap !== "function") { reject(new Error("This browser cannot process local images safely.")); return; }
    createImageBitmap(file).then(bitmap => {
      const maxSide = 1800, scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      if (!context) { bitmap.close?.(); reject(new Error("Image processing is unavailable.")); return; }
      context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close?.();
      canvas.toBlob(blob => {
        if (!blob) { reject(new Error("Could not process this image.")); return; }
        if (blob.size > MAX_IMAGE_BYTES) { reject(new Error("Processed image is still larger than 1.5 MB.")); return; }
        resolve(blob);
      }, "image/jpeg", 0.82);
    }).catch(() => reject(new Error("This image could not be opened.")));
  });
}
async function addImages(files) {
  const selected = Array.from(files || []);
  if (!selected.length) return;
  try {
    const existing = await imageLibraryList();
    if (existing.length + selected.length > MAX_LIBRARY_IMAGES) {
      setStatus("studio-image-status", "The library holds up to 40 images. Remove an image before adding more.", "error");
      return;
    }
    let added = 0;
    let usedBytes = existing.reduce((total, record) => total + (record.blob?.size || 0), 0);
    for (const file of selected) {
      try {
        const blob = await imageFileToBlob(file);
        if (usedBytes + blob.size > MAX_LIBRARY_BYTES) throw new Error("The image library has a 10 MB storage limit. Remove an image before adding more.");
        await imageLibraryPut({id: makeId().replace(/[^A-Za-z0-9_-]/g, ""), name: String(file.name || "image").slice(0, 120), type: "image/jpeg", blob, createdAt: new Date().toISOString()});
        usedBytes += blob.size;
        added++;
      } catch (error) {
        setStatus("studio-image-status", (file.name || "Image") + ": " + error.message, "error");
      }
    }
    await renderImageLibrary();
    if (added) setStatus("studio-image-status", added + " image(s) added to this device's library.", "success");
  } catch (error) {
    setStatus("studio-image-status", error.message || "Image library is unavailable.", "error");
  }
}
function insertImageIntoDocument(id, name) {
  const alt = String(name || "Image").replace(/\.[^.]+$/, "").replace(/[\[\]\n\r]/g, " ").slice(0, 100) || "Image";
  const editor = $("studio-editor"), marker = "![" + alt + "](pocket-image:" + id + ")";
  const start = editor.selectionStart, end = editor.selectionEnd;
  const before = editor.value.slice(0, start), after = editor.value.slice(end);
  const prefix = before && !before.endsWith("\n") ? "\n" : "";
  const suffix = after && !after.startsWith("\n") ? "\n" : "";
  editor.value = before + prefix + marker + suffix + after;
  const cursor = (before + prefix + marker + suffix).length;
  editor.setSelectionRange(cursor, cursor);
  editor.dispatchEvent(new Event("input", {bubbles: true}));
  editor.focus();
  setStatus("studio-image-status", "Image reference inserted into your document.", "success");
}
async function renderImageLibrary() {
  const root = $("studio-image-gallery");
  galleryImageUrls.forEach(url => URL.revokeObjectURL(url));
  galleryImageUrls = [];
  root.replaceChildren();
  try {
    const images = await imageLibraryList();
    if (!images.length) {
      const empty = document.createElement("div"); empty.className = "studio-empty";
      empty.textContent = "Your image library is empty. Add a JPG, PNG or WebP image to begin.";
      root.append(empty); return;
    }
    images.forEach(record => {
      const card = document.createElement("div"); card.className = "studio-image-card";
      const image = document.createElement("img"); image.alt = record.name || "Saved image";
      const url = URL.createObjectURL(record.blob); galleryImageUrls.push(url); image.src = url;
      const name = document.createElement("div"); name.className = "studio-image-name"; name.textContent = record.name || "Image";
      const insert = document.createElement("button"); insert.type = "button"; insert.className = "secondary"; insert.textContent = "Insert";
      insert.addEventListener("click", () => insertImageIntoDocument(record.id, record.name));
      const actionGroup = document.createElement("div"); actionGroup.className = "studio-image-actions";
      const rename = document.createElement("button"); rename.type = "button"; rename.className = "secondary"; rename.textContent = "Rename";
      rename.addEventListener("click", async () => {
        const next = window.prompt("Image name", record.name || "Image");
        if (next === null) return;
        const name = next.trim().slice(0, 120);
        if (!name) { setStatus("studio-image-status", "Image name cannot be empty.", "error"); return; }
        try { await imageLibraryPut({...record, name}); await renderImageLibrary(); setStatus("studio-image-status", "Image renamed.", "success"); }
        catch (error) { setStatus("studio-image-status", error.message || "Could not rename image.", "error"); }
      });
      const replace = document.createElement("button"); replace.type = "button"; replace.className = "secondary"; replace.textContent = "Replace";
      replace.addEventListener("click", () => {
        const picker = document.createElement("input"); picker.type = "file"; picker.accept = "image/jpeg,image/png,image/webp";
        picker.addEventListener("change", async () => {
          const file = picker.files?.[0]; if (!file) return;
          try {
            const blob = await imageFileToBlob(file);
            const total = (await imageLibraryList()).reduce((sum, entry) => sum + (entry.id === record.id ? 0 : (entry.blob?.size || 0)), 0);
            if (total + blob.size > MAX_LIBRARY_BYTES) throw new Error("Replacement would exceed the 10 MB image-library limit.");
            await imageLibraryPut({...record, name:String(file.name || record.name).slice(0,120), type:"image/jpeg", blob});
            await renderImageLibrary(); setStatus("studio-image-status", "Image replaced. Existing document references still work.", "success");
          } catch (error) { setStatus("studio-image-status", error.message || "Could not replace image.", "error"); }
        });
        picker.click();
      });
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "secondary draft-delete"; remove.textContent = "Remove";
      remove.addEventListener("click", async () => {
        const references = [editorValues().content, ...drafts.map(draft => draft.content || "")].some(content => content.includes("pocket-image:" + record.id));
        if (references && !window.confirm("This image is referenced by a document. Remove it from the library anyway? Those document references will no longer display the image.")) return;
        try { await imageLibraryDelete(record.id); await renderImageLibrary(); setStatus("studio-image-status", "Image removed from this device.", "success"); }
        catch (error) { setStatus("studio-image-status", error.message || "Could not remove image.", "error"); }
      });
      actionGroup.append(rename, replace, remove);
      card.append(image, name, insert, actionGroup); root.append(card);
    });
  } catch (error) {
    const empty = document.createElement("div"); empty.className = "studio-empty";
    empty.textContent = error.message || "Image library is unavailable in this browser.";
    root.append(empty);
  }
}
function clearPreviewImageUrls() {
  previewImageUrls.forEach(url => URL.revokeObjectURL(url));
  previewImageUrls = [];
}
async function hydratePreviewImages() {
  const nodes = $("studio-preview-content").querySelectorAll("img[data-pocket-image]");
  for (const node of nodes) {
    try {
      const db = await openImageDatabase();
      const record = await new Promise((resolve, reject) => {
        const request = db.transaction(IMAGE_STORE_NAME, "readonly").objectStore(IMAGE_STORE_NAME).get(node.dataset.pocketImage);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error);
      });
      if (record?.blob) {
        const url = URL.createObjectURL(record.blob); previewImageUrls.push(url); node.src = url;
      } else {
        node.alt = (node.alt || "Image") + " (missing from local library)";
        node.classList.add("studio-image-missing");
      }
    } catch (error) { node.alt = (node.alt || "Image") + " (could not load)"; }
  }
}
function imageBlobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error || new Error("Could not encode image for backup."));
    reader.readAsDataURL(blob);
  });
}
function imageDataUrlToBlob(dataUrl) {
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new Error("Backup contains an unsupported image format.");
  const binary = atob(match[1]);
  if (binary.length > MAX_IMAGE_BYTES) throw new Error("A backup image exceeds the 1.5 MB limit.");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], {type: "image/jpeg"});
}

function escapePreviewHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function markdownInline(value) {
  let text = escapePreviewHtml(value);
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
  text = text.replace(/!\[([^\]]*)\]\(pocket-image:([A-Za-z0-9_-]+)\)/g, '<img data-pocket-image="$2" alt="$1" loading="eager">');
  text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/~~(.+?)~~/g, "<del>$1</del>");
  text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  return text;
}
function markdownToPreview(source) {
  const lines = String(source || "").replace(/\r\n?/g, "\n").split("\n");
  const output = [];
  let listType = "";
  const closeList = () => { if (listType) { output.push(listType === "ul" ? "</ul>" : "</ol>"); listType = ""; } };
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) { closeList(); continue; }
    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    const bullet = /^[-*+]\s+(.+)$/.exec(trimmed);
    const numbered = /^\d+[.)]\s+(.+)$/.exec(trimmed);
    if (heading) { closeList(); const level = heading[1].length; output.push("<h" + level + ">" + markdownInline(heading[2]) + "</h" + level + ">"); }
    else if (/^(---+|___+|\*\*\*+)$/.test(trimmed)) { closeList(); output.push("<hr>"); }
    else if (bullet || numbered) {
      const wanted = bullet ? "ul" : "ol";
      if (listType !== wanted) { closeList(); listType = wanted; output.push(wanted === "ul" ? "<ul>" : "<ol>"); }
      output.push("<li>" + markdownInline((bullet || numbered)[1]) + "</li>");
    } else if (trimmed.startsWith(">")) { closeList(); output.push("<blockquote><p>" + markdownInline(trimmed.replace(/^>\s?/, "")) + "</p></blockquote>"); }
    else { closeList(); output.push("<p>" + markdownInline(trimmed) + "</p>"); }
  }
  closeList();
  return output.join("\n");
}
async function updateDocumentPreview() {
  const values = editorValues();
  if (!values.content.trim()) {
    setStatus("studio-status", "Write some content before opening a document preview.", "error");
    return false;
  }
  $("studio-preview-title").textContent = values.title;
  clearPreviewImageUrls();
  $("studio-preview-content").innerHTML = markdownToPreview(values.content);
  $("studio-print-preview").hidden = false;
  await hydratePreviewImages();
  $("studio-print-preview").scrollIntoView({behavior: "smooth", block: "start"});
  return true;
}
async function printDocumentPdf() {
  if (!$("studio-print-preview").hidden) {
    const values = editorValues();
    if (!values.content.trim()) { setStatus("studio-status", "Write some content before exporting a PDF.", "error"); return; }
    $("studio-preview-title").textContent = values.title;
    clearPreviewImageUrls();
    $("studio-preview-content").innerHTML = markdownToPreview(values.content);
    await hydratePreviewImages();
  } else if (!(await updateDocumentPreview())) return;
  await Promise.all([...$("studio-preview-content").querySelectorAll("img")].map(image => image.decode?.().catch(() => {}) || Promise.resolve()));
  document.body.classList.add("printing");
  const cleanup = () => document.body.classList.remove("printing");
  window.addEventListener("afterprint", cleanup, {once: true});
  window.print();
  setTimeout(cleanup, 1500);
  setStatus("studio-status", "Print dialog opened. Choose Save as PDF to create a PDF file.", "success");
}

async function exportDocumentHtml() {
 const values=editorValues();
 if(!values.content.trim()){setStatus("studio-status","Write some content before exporting HTML.","error");return;}
 try{
  const content=document.createElement("div");content.innerHTML=markdownToPreview(values.content);
  const nodes=[...content.querySelectorAll("img[data-pocket-image]")];const db=await openImageDatabase();
  for(const node of nodes){
   const record=await new Promise((resolve,reject)=>{const request=db.transaction(IMAGE_STORE_NAME,"readonly").objectStore(IMAGE_STORE_NAME).get(node.dataset.pocketImage);request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error||new Error("Could not read a document image."));});
   if(!record?.blob)throw new Error("A referenced image is missing from the library. Restore or replace it before exporting.");
   node.src=await imageBlobToDataUrl(record.blob);node.removeAttribute("data-pocket-image");node.removeAttribute("loading");
  }
  const title=values.title||"Untitled document";
  const safeTitle=title.replace(/[&<>"]/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[ch]));
  const output="<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>"+safeTitle+"</title><style>body{max-width:820px;margin:40px auto;padding:0 20px;font:16px/1.65 system-ui,sans-serif;color:#222}img{display:block;max-width:100%;height:auto;margin:18px auto}blockquote{border-left:4px solid #888;padding-left:16px;color:#555}pre,code{white-space:pre-wrap;background:#f3f3f3;padding:2px 4px}hr{border:0;border-top:1px solid #ccc}</style></head><body><h1>"+safeTitle+"</h1>"+content.innerHTML+"</body></html>";
  const url=URL.createObjectURL(new Blob([output],{type:"text/html;charset=utf-8"}));const link=document.createElement("a");const safeName=title.replace(/[^\p{L}\p{N}_-]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,70)||"pocket-creator-document";link.href=url;link.download=safeName+".html";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
  setStatus("studio-status","Self-contained HTML exported with "+nodes.length+" embedded image(s).","success");
 }catch(error){setStatus("studio-status","HTML export stopped: "+(error.message||"could not prepare document."),"error");}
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
  renderWorkspaceDashboard();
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
    const edit = document.createElement("button");
    edit.type = "button"; edit.className = "secondary"; edit.textContent = "Edit";
    edit.addEventListener("click", () => editPlannerItem(item.id));
    const cycle = document.createElement("button");
    cycle.type = "button"; cycle.className = "secondary";
    cycle.textContent = item.status === "published" ? "Mark idea" : "Next status";
    cycle.addEventListener("click", () => cyclePlannerStatus(item.id));
    const remove = document.createElement("button");
    remove.type = "button"; remove.className = "secondary draft-delete"; remove.textContent = "Delete";
    remove.addEventListener("click", () => deletePlannerItem(item.id));
    actions.append(edit, cycle, remove);
    row.append(main, actions);
    root.append(row);
  });
}
function persistPlanner(next) {
  try {
    localStorage.setItem(PLANNER_KEY, JSON.stringify(next));
    planner = next;
    renderPlanner(); renderCalendar();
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
  const editId = $("planner-edit-id").value;
  const existing = planner.find(item => item.id === editId);
  if (!existing && planner.length >= MAX_PLANNER_ITEMS) {
    setStatus("planner-status-message", "Planner limit reached. Delete an older item first.", "error");
    return;
  }
  const entry = {
    ...(existing || {}), id: existing?.id || makeId(), title: title.slice(0, 160),
    date: $("planner-date").value, status: $("planner-status").value,
    createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  const next = existing ? planner.map(item => item.id === editId ? entry : item) : [entry, ...planner];
  if (persistPlanner(next)) {
    resetPlannerForm();
    setStatus("planner-status-message", existing ? "Planner item updated." : "Added to your local content planner.", "success");
  }
}
function resetPlannerForm() {
  $("planner-edit-id").value = "";
  $("planner-title").value = "";
  $("planner-date").value = "";
  $("planner-status").value = "idea";
  $("planner-add").textContent = "Add to planner";
  $("planner-cancel-edit").hidden = true;
}
function editPlannerItem(id) {
  const item = planner.find(entry => entry.id === id);
  if (!item) return;
  $("planner-edit-id").value = item.id;
  $("planner-title").value = item.title || "";
  $("planner-date").value = item.date || "";
  $("planner-status").value = ["idea", "drafting", "ready", "published"].includes(item.status) ? item.status : "idea";
  $("planner-add").textContent = "Save changes";
  $("planner-cancel-edit").hidden = false;
  $("planner-title").focus();
  setStatus("planner-status-message", "Editing planner item. Change its date or status, then save.", "success");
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

function insertMarkdown(format) {
 const editor=$("studio-editor"), start=editor.selectionStart, end=editor.selectionEnd;
 const selected=editor.value.slice(start,end), lineStart=editor.value.lastIndexOf("\n",start-1)+1;
 const rawEnd=editor.value.indexOf("\n",end), lineEnd=rawEnd<0?editor.value.length:rawEnd;
 const line=editor.value.slice(lineStart,lineEnd); let before="",after="",replacement=selected;
 if(format==="bold"){before="**";after="**";replacement||="bold text";}
 else if(format==="italic"){before="*";after="*";replacement||="italic text";}
 else if(format==="heading"){replacement=line.startsWith("## ")?line.slice(3):"## "+line;}
 else if(format==="bullet"){replacement=line.split("\n").map(x=>x.startsWith("- ")?x:"- "+x).join("\n");}
 else if(format==="number"){replacement=line.split("\n").map((x,i)=>/^\d+\. /.test(x)?x:(i+1)+". "+x).join("\n");}
 else if(format==="quote"){replacement=line.split("\n").map(x=>x.startsWith("> ")?x:"> "+x).join("\n");}
 else if(format==="divider"){replacement="\n---\n";}
 const block=["heading","bullet","number","quote"].includes(format);
 editor.setRangeText(before+replacement+after,block?lineStart:start,block?lineEnd:end,"select");
 editor.focus();updateMetrics();persistCurrent();
}
function saveCustomTemplate(){
 const name=$("custom-template-name").value.trim(),content=$("studio-editor").value.trim();
 if(!name||!content){setStatus("studio-status","Enter a template name and write some content first.","error");return;}
 const next=[{id:makeId(),name:name.slice(0,60),content:content.slice(0,50000),updatedAt:new Date().toISOString()},...customTemplates.filter(x=>x.name.toLowerCase()!==name.toLowerCase())].slice(0,MAX_CUSTOM_TEMPLATES);
 try{localStorage.setItem(CUSTOM_TEMPLATES_KEY,JSON.stringify(next));customTemplates=next;renderCustomTemplates();$("custom-template-name").value="";setStatus("studio-status","Custom template saved on this device.","success");}
 catch(error){setStatus("studio-status","Could not save this custom template locally.","error");}
}
function renderCustomTemplates(){
 const select=$("studio-template");
 [...select.options].filter(option=>option.dataset.custom==="true").forEach(option=>option.remove());
 if(customTemplates.length){const group=document.createElement("optgroup");group.label="Your custom templates";customTemplates.forEach(item=>{const option=new Option(item.name,"custom:"+item.id);option.dataset.custom="true";group.append(option);});select.append(group);}
}
function useCustomTemplate(id){
 const item=customTemplates.find(x=>x.id===id);if(!item)return;
 if($("studio-editor").value.trim()&&!window.confirm("Replace the current editor content with this template? Save your current draft first if needed."))return;
 $("studio-editor").value=item.content;$("studio-title").value=item.name+" draft";activeId="";updateMetrics();persistCurrent();setStatus("studio-status","Custom template inserted.","success");
}
function renderCalendar(){
 const root=$("studio-calendar");if(!root)return;root.replaceChildren();
 const year=calendarMonth.getFullYear(),month=calendarMonth.getMonth();
 $("calendar-month-label").textContent=calendarMonth.toLocaleDateString(undefined,{month:"long",year:"numeric"});
 ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].forEach(day=>{const cell=document.createElement("div");cell.className="studio-calendar-weekday";cell.textContent=day;cell.setAttribute("role","columnheader");root.append(cell);});
 const first=new Date(year,month,1).getDay(),count=new Date(year,month+1,0).getDate(),total=Math.ceil((first+count)/7)*7,today=new Date();
 const todayKey=[today.getFullYear(),String(today.getMonth()+1).padStart(2,"0"),String(today.getDate()).padStart(2,"0")].join("-");
 for(let i=0;i<total;i++){
  const date=new Date(year,month,1-first+i),key=[date.getFullYear(),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  const items=planner.filter(item=>item.date===key),button=document.createElement("button");button.type="button";button.className="studio-calendar-day";
  if(date.getMonth()!==month)button.classList.add("is-outside");if(key===todayKey)button.classList.add("is-today");if(key===selectedCalendarDate)button.classList.add("is-selected");if(items.length)button.classList.add("has-items");
  button.textContent=String(date.getDate());button.setAttribute("role","gridcell");
  button.setAttribute("aria-label",date.toLocaleDateString(undefined,{dateStyle:"full"})+(items.length?", "+items.length+" planned item(s)":""));
  button.addEventListener("click",()=>{selectedCalendarDate=key;$("planner-date").value=key;renderCalendar();$("planner-title").focus();setStatus("planner-status-message","Selected "+date.toLocaleDateString()+". Add a content idea for this date.","success");});
  root.append(button);
 }
}
function changeCalendarMonth(delta){calendarMonth=new Date(calendarMonth.getFullYear(),calendarMonth.getMonth()+delta,1);selectedCalendarDate="";renderCalendar();}

async function exportWorkspaceBackup() {
  const current = editorValues();
  const backupDrafts = [...drafts];
  if (current.content.trim()) {
    const index = backupDrafts.findIndex(item => item.id === activeId);
    const existing = index >= 0 ? backupDrafts[index] : null;
    const entry = {
      id: existing?.id || makeId(), ...current,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    if (index >= 0) backupDrafts[index] = entry;
    else if (backupDrafts.length < MAX_DRAFTS) backupDrafts.unshift(entry);
  }
  let images;
  try {
    images = await imageLibraryList();
    images = await Promise.all(images.map(async record => ({
      id: record.id, name: String(record.name || "Image").slice(0, 120),
      createdAt: String(record.createdAt || ""), dataUrl: await imageBlobToDataUrl(record.blob)
    })));
  } catch (error) {
    setStatus("studio-status", "Backup stopped: " + (error.message || "could not read image library."), "error");
    return;
  }
  const imageBytes = images.reduce((total, item) => total + (item.dataUrl.length * 3 / 4), 0);
  if (imageBytes > MAX_LIBRARY_BYTES) {
    setStatus("studio-status", "Backup stopped: the image library exceeds the 10 MB backup limit.", "error");
    return;
  }
  const payload = {
    schemaVersion: 2, exportedAt: new Date().toISOString(),
    drafts: backupDrafts, planner, customTemplates, images
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "pocket-creator-workspace-backup.json";
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  try { localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString()); } catch (error) {}
  await refreshStorageHealth();
  setStatus("studio-status", "Workspace and " + images.length + " image(s) exported. Keep this backup somewhere safe.", "success");
}
function importWorkspaceBackup(file) {
  if (!file) return;
  if (file.size > 30 * 1024 * 1024) {
    setStatus("studio-status", "Backup is larger than the 30 MB safety limit.", "error");
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => setStatus("studio-status", "Could not read the selected backup file.", "error");
  reader.onload = async () => {
    try {
      const data = JSON.parse(String(reader.result || ""));
      const validArray = (value, max) => Array.isArray(value) && value.length <= max;
      if (!data || ![1, 2].includes(data.schemaVersion) ||
          !validArray(data.drafts, MAX_DRAFTS) ||
          !validArray(data.planner, MAX_PLANNER_ITEMS) ||
          !validArray(data.customTemplates, MAX_CUSTOM_TEMPLATES)) {
        throw new Error("Unsupported or invalid backup structure.");
      }
      const cleanText = (value, max) => typeof value === "string" ? value.slice(0, max) : "";
      const safeDrafts = data.drafts.map(item => {
        if (!item || typeof item !== "object" || typeof item.id !== "string" || typeof item.content !== "string") throw new Error("Invalid draft entry.");
        return {
          id: item.id.slice(0, 100), title: cleanText(item.title, 120) || "Untitled document",
          category: cleanText(item.category, 60) || "General", folder: cleanText(item.folder, 60),
          content: cleanText(item.content, 50000), createdAt: cleanText(item.createdAt, 40),
          updatedAt: cleanText(item.updatedAt, 40)
        };
      });
      const safePlanner = data.planner.map(item => {
        if (!item || typeof item !== "object" || typeof item.id !== "string" || typeof item.title !== "string") throw new Error("Invalid planner entry.");
        return {
          id: item.id.slice(0, 100), title: cleanText(item.title, 160),
          date: /^\d{4}-\d{2}-\d{2}$/.test(item.date || "") ? item.date : "",
          status: ["idea", "drafting", "ready", "published"].includes(item.status) ? item.status : "idea",
          createdAt: cleanText(item.createdAt, 40), updatedAt: cleanText(item.updatedAt, 40)
        };
      });
      const safeImages = data.schemaVersion === 2 ? (validArray(data.images, MAX_LIBRARY_IMAGES) ? data.images.map(item => {
        if (!item || typeof item !== "object" || typeof item.id !== "string" || typeof item.dataUrl !== "string") throw new Error("Invalid image backup entry.");
        const id = item.id.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 100);
        if (!id) throw new Error("Backup contains an invalid image identifier.");
        return {id, name: cleanText(item.name, 120) || "Image", type: "image/jpeg", blob: imageDataUrlToBlob(item.dataUrl), createdAt: cleanText(item.createdAt, 40)};
      }) : (() => { throw new Error("Invalid image backup list."); })()) : [];
      const imageTotal = safeImages.reduce((total, item) => total + item.blob.size, 0);
      if (imageTotal > MAX_LIBRARY_BYTES) throw new Error("Combined restored images exceed the 10 MB limit.");
      const safeTemplates = data.customTemplates.map(item => {
        if (!item || typeof item !== "object" || typeof item.name !== "string" || typeof item.content !== "string") throw new Error("Invalid custom template.");
        return {id: cleanText(item.id, 100) || makeId(), name: cleanText(item.name, 60) || "Custom template", content: cleanText(item.content, 50000), updatedAt: cleanText(item.updatedAt, 40)};
      });
      if (!window.confirm("Restore this backup and replace the current drafts, planner, custom templates and image library on this device? Export a backup of current work first if you need to keep it.")) return;
      const previousImages = await imageLibraryList();
      const previous = {
        drafts: localStorage.getItem(DRAFTS_KEY), planner: localStorage.getItem(PLANNER_KEY),
        templates: localStorage.getItem(CUSTOM_TEMPLATES_KEY)
      };
      try {
        await imageLibraryReplace(safeImages);
        localStorage.setItem(DRAFTS_KEY, JSON.stringify(safeDrafts));
        localStorage.setItem(PLANNER_KEY, JSON.stringify(safePlanner));
        localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(safeTemplates));
      } catch (storageError) {
        await imageLibraryReplace(previousImages).catch(() => {});
        [[DRAFTS_KEY, previous.drafts], [PLANNER_KEY, previous.planner], [CUSTOM_TEMPLATES_KEY, previous.templates]]
          .forEach(([key, value]) => { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); });
        throw storageError;
      }
      drafts = safeDrafts; planner = safePlanner; customTemplates = safeTemplates; activeId = "";
      $("studio-title").value = ""; $("studio-category").value = "General";
      $("studio-folder").value = ""; $("studio-editor").value = "";
      persistCurrent(); renderCustomTemplates(); updateMetrics(); renderDrafts(); renderPlanner(); renderCalendar(); await renderImageLibrary();
      setStatus("studio-status", "Backup restored, including " + safeImages.length + " image(s).", "success");
    } catch (error) {
      setStatus("studio-status", "Backup not restored: " + (error.message || "invalid file"), "error");
    }
  };
  reader.readAsText(file);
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
  $("studio-folder").addEventListener("input",()=>{persistCurrent();clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(activeId)saveDraft({quiet:true});},700);});
  $("studio-search").addEventListener("input",renderDrafts);$("studio-folder-filter").addEventListener("change",renderDrafts);
  $("save-custom-template").addEventListener("click",saveCustomTemplate);
  $("studio-template").addEventListener("change", event => {
    const value = event.target.value;
    if (value.startsWith("custom:")) {
      useCustomTemplate(value.slice(7));
      event.target.value = "";
      return;
    }
    const template = templates[value];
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
  document.querySelectorAll("[data-format]").forEach(button=>button.addEventListener("click",()=>insertMarkdown(button.dataset.format)));
  $("calendar-prev").addEventListener("click",()=>changeCalendarMonth(-1));$("calendar-next").addEventListener("click",()=>changeCalendarMonth(1));
  $("studio-image-add").addEventListener("click", () => $("studio-image-files").click());
  $("studio-image-files").addEventListener("change", async event => {
    await addImages(event.target.files);
    event.target.value = "";
  });
  renderImageLibrary();
  $("studio-backup-export").addEventListener("click", exportWorkspaceBackup);
  $("studio-storage-check").addEventListener("click", refreshStorageHealth);
  $("studio-storage-protect").addEventListener("click", requestPersistentWorkspaceStorage);
  refreshStorageHealth();
  $("studio-backup-import").addEventListener("click", () => $("studio-backup-file").click());
  $("studio-backup-file").addEventListener("change", event => {
    importWorkspaceBackup(event.target.files?.[0]);
    event.target.value = "";
  });
  $("planner-cancel-edit").addEventListener("click", () => {
    resetPlannerForm();
    setStatus("planner-status-message", "Planner edit cancelled.", "success");
  });
  $("studio-preview").addEventListener("click", updateDocumentPreview);
  $("studio-preview-close").addEventListener("click", () => { $("studio-print-preview").hidden = true; });
  $("studio-print-pdf").addEventListener("click", printDocumentPdf);
  $("studio-export-html").addEventListener("click", exportDocumentHtml);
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
      $("studio-folder").value = current.folder || "";
      $("studio-editor").value = typeof current.content === "string" ? current.content : "";
      activeId = typeof current.activeId === "string" ? current.activeId : "";
    }
  } catch (error) {
    console.warn("Standalone workspace state could not be restored:", error);
  }
  renderCustomTemplates(); updateMetrics(); renderDrafts(); renderPlanner(); renderCalendar();
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initStandaloneWorkspace, {once: true});
} else {
  initStandaloneWorkspace();
}
