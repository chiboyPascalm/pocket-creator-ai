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
function escapePreviewHtml(value) {
  return String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function markdownInline(value) {
  let text = escapePreviewHtml(value);
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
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
function updateDocumentPreview() {
  const values = editorValues();
  if (!values.content.trim()) {
    setStatus("studio-status", "Write some content before opening a document preview.", "error");
    return false;
  }
  $("studio-preview-title").textContent = values.title;
  $("studio-preview-content").innerHTML = markdownToPreview(values.content);
  $("studio-print-preview").hidden = false;
  $("studio-print-preview").scrollIntoView({behavior: "smooth", block: "start"});
  return true;
}
function printDocumentPdf() {
  if (!$("studio-print-preview").hidden) {
    const values = editorValues();
    if (!values.content.trim()) { setStatus("studio-status", "Write some content before exporting a PDF.", "error"); return; }
    $("studio-preview-title").textContent = values.title;
    $("studio-preview-content").innerHTML = markdownToPreview(values.content);
  } else if (!updateDocumentPreview()) return;
  document.body.classList.add("printing");
  const cleanup = () => document.body.classList.remove("printing");
  window.addEventListener("afterprint", cleanup, {once: true});
  window.print();
  setTimeout(cleanup, 1500);
  setStatus("studio-status", "Print dialog opened. Choose Save as PDF to create a PDF file.", "success");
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

function exportWorkspaceBackup() {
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
  const payload = {
    schemaVersion: 1, exportedAt: new Date().toISOString(),
    drafts: backupDrafts, planner, customTemplates
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {type: "application/json;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = "pocket-creator-workspace-backup.json";
  document.body.append(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus("studio-status", "Workspace backup exported. Keep this file somewhere safe.", "success");
}
function importWorkspaceBackup(file) {
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    setStatus("studio-status", "Backup is larger than the 5 MB safety limit.", "error");
    return;
  }
  const reader = new FileReader();
  reader.onerror = () => setStatus("studio-status", "Could not read the selected backup file.", "error");
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || ""));
      const validArray = (value, max) => Array.isArray(value) && value.length <= max;
      if (!data || data.schemaVersion !== 1 ||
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
      const safeTemplates = data.customTemplates.map(item => {
        if (!item || typeof item !== "object" || typeof item.name !== "string" || typeof item.content !== "string") throw new Error("Invalid custom template.");
        return {id: cleanText(item.id, 100) || makeId(), name: cleanText(item.name, 60) || "Custom template", content: cleanText(item.content, 50000), updatedAt: cleanText(item.updatedAt, 40)};
      });
      if (!window.confirm("Restore this backup and replace the current drafts, planner and custom templates on this device? Export a backup of current work first if you need to keep it.")) return;
      const previous = {
        drafts: localStorage.getItem(DRAFTS_KEY), planner: localStorage.getItem(PLANNER_KEY),
        templates: localStorage.getItem(CUSTOM_TEMPLATES_KEY)
      };
      try {
        localStorage.setItem(DRAFTS_KEY, JSON.stringify(safeDrafts));
        localStorage.setItem(PLANNER_KEY, JSON.stringify(safePlanner));
        localStorage.setItem(CUSTOM_TEMPLATES_KEY, JSON.stringify(safeTemplates));
      } catch (storageError) {
        [[DRAFTS_KEY, previous.drafts], [PLANNER_KEY, previous.planner], [CUSTOM_TEMPLATES_KEY, previous.templates]]
          .forEach(([key, value]) => { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); });
        throw storageError;
      }
      drafts = safeDrafts; planner = safePlanner; customTemplates = safeTemplates; activeId = "";
      $("studio-title").value = ""; $("studio-category").value = "General";
      $("studio-folder").value = ""; $("studio-editor").value = "";
      persistCurrent(); renderCustomTemplates(); updateMetrics(); renderDrafts(); renderPlanner(); renderCalendar();
      setStatus("studio-status", "Backup restored on this device.", "success");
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
  $("studio-backup-export").addEventListener("click", exportWorkspaceBackup);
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
