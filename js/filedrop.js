// Lets the import boxes (textarea#csv on the Schedule, Vendors and Drawing pages) take a file:
// a "Choose a file" button, or drag a file onto the box. CSV and text files are read directly;
// Excel files (.xlsx, .xls) are read with SheetJS, loaded only when needed. The file's rows land
// in the box as text, so the page's usual check and preview run before anything is saved.
(function () {
  const XLSX_URL = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
  let loading = null;
  const loadXLSX = () => loading || (loading = new Promise((ok, no) => {
    if (window.XLSX) return ok();
    const s = document.createElement("script"); s.src = XLSX_URL; s.onload = ok;
    s.onerror = () => { loading = null; no(new Error("The Excel reader didn't load. Save the file as CSV and try again.")); };
    document.head.appendChild(s);
  }));

  async function readFile(file) {
    const name = file.name.toLowerCase();
    if (/\.(xlsx|xlsm|xls)$/.test(name)) {
      await loadXLSX();
      const wb = window.XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      // Times and dates come out as Excel shows them (10:30, 6/2/2027).
      return window.XLSX.utils.sheet_to_csv(sheet, { blankrows: false, rawNumbers: false });
    }
    if (/\.(csv|txt|tsv)$/.test(name) || /text/.test(file.type)) return (await file.text()).replace(/^﻿/, "");
    throw new Error("Use a CSV or Excel file (.csv, .xlsx).");
  }

  function attach(box) {
    const bar = document.createElement("div");
    bar.className = "filebar";
    bar.innerHTML = '<button type="button" class="btn small">Choose a file</button><span>or drag a CSV or Excel file onto the box. Pasting still works too.</span><input type="file" hidden accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv">';
    box.parentNode.insertBefore(bar, box);
    const input = bar.querySelector("input"), btn = bar.querySelector("button"), note = bar.querySelector("span");
    const plain = note.textContent;
    const say = (t, bad) => { note.textContent = t; note.style.color = bad ? "var(--bad)" : ""; };

    async function use(file) {
      if (!file) return;
      say(`Reading ${file.name}…`);
      try {
        const text = await readFile(file);
        box.value = text.trim() + "\n";
        box.dispatchEvent(new Event("input", { bubbles: true }));
        say(`${file.name} is loaded below. Check it, then import.`);
      } catch (e) { say(e.message, true); }
      input.value = "";
    }
    btn.addEventListener("click", () => input.click());
    input.addEventListener("change", () => use(input.files[0]));
    box.addEventListener("dragover", (e) => { e.preventDefault(); box.classList.add("dropping"); });
    box.addEventListener("dragleave", () => box.classList.remove("dropping"));
    box.addEventListener("drop", (e) => {
      if (!e.dataTransfer || !e.dataTransfer.files.length) return; // dropped text: let it paste normally
      e.preventDefault(); box.classList.remove("dropping"); use(e.dataTransfer.files[0]);
    });
    box.addEventListener("input", () => { if (!box.value.trim()) say(plain); });
  }

  const css = document.createElement("style");
  css.textContent = ".filebar{display:flex;align-items:center;flex-wrap:wrap;gap:10px;margin:0 0 10px;font-size:13px;color:var(--ink-3)}" +
    "textarea.dropping{outline:3px dashed var(--gold);outline-offset:2px;background:#fbf6ec}";
  document.head.appendChild(css);
  const go = () => document.querySelectorAll("textarea#csv").forEach(attach);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();
