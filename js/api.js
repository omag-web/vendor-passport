// Data layer for vendor.html and admin.html.
// Two backends with the same functions: Supabase (when config.js is filled in) and DEMO (localStorage).
(function () {
  const cfg = window.PASSPORT_CONFIG || {};
  const LIVE = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);

  const CATEGORIES = ["Public works", "Utilities", "Insurance & risk", "Public safety", "Technology",
    "Finance", "Legal", "Training & HR", "Engineering", "Other"];
  const LIMITS = { short_name: 24, blurb: 160 };

  // Same rules as the database, so the vendor sees problems before saving.
  function validate(f) {
    const e = {};
    if (!f.short_name || !f.short_name.trim()) e.short_name = "Add the name attendees will see.";
    else if (f.short_name.trim().length > LIMITS.short_name) e.short_name = `Keep it to ${LIMITS.short_name} characters.`;
    if (f.blurb && f.blurb.trim().length > LIMITS.blurb) e.blurb = `Keep it to ${LIMITS.blurb} characters.`;
    if (f.website && !/^https:\/\/[^\s<>"]+$/i.test(f.website.trim())) e.website = "Use a full address starting with https://";
    if (f.lead_email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.lead_email.trim())) e.lead_email = "That email address doesn't look right.";
    if (f.category && !CATEGORIES.includes(f.category)) e.category = "Pick a category.";
    return e;
  }

  /* ----------------------------- Supabase ----------------------------- */
  let sb = null;
  function client() {
    if (!sb) sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    return sb;
  }
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  const live = {
    vendorGet: async (token) => must(await client().rpc("vendor_get", { p_token: token })),
    vendorSubmit: async (token, f) => must(await client().rpc("vendor_submit", {
      p_token: token, p_short_name: f.short_name, p_blurb: f.blurb, p_website: f.website,
      p_category: f.category, p_lead_email: f.lead_email, p_logo_data: f.logo_data || "",
    })),
    signIn: async (email, password) => must(await client().auth.signInWithPassword({ email, password })),
    signOut: async () => { await client().auth.signOut(); },
    currentAdmin: async () => {
      const { data } = await client().auth.getSession();
      const user = data.session && data.session.user;
      if (!user) return null;
      const ok = must(await client().rpc("is_admin"));
      return ok ? { email: user.email } : { email: user.email, notAdmin: true };
    },
    listVendors: async () => must(await client().from("vendors").select("*").order("company")),
    updateVendor: async (id, patch) =>
      must(await client().from("vendors").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select().single()),
    insertVendors: async (rows) => must(await client().from("vendors").insert(rows).select()),
    deleteVendor: async (id) => {
      const gone = must(await client().from("vendors").delete().eq("id", id).select("id"));
      if (!gone.length) throw new Error("Nothing was deleted. Check that this account is on the admins list.");
    },
    getLocked: async () => {
      const rows = must(await client().from("settings").select("value").eq("key", "intake_locked"));
      return rows.length ? rows[0].value === true : false;
    },
    setLocked: async (on) => must(await client().from("settings").upsert({ key: "intake_locked", value: on })),

    // passport (anon, needs a pass token or booth code)
    boothCard: async (code) => must(await client().rpc("booth_card", { p_code: code })),
    passportGet: async (pass) => must(await client().rpc("passport_get", { p_pass: pass })),
    passportStamp: async (pass, code) => must(await client().rpc("passport_stamp", { p_pass: pass, p_code: code })),
    passportUndo: async (pass, code) => must(await client().rpc("passport_undo", { p_pass: pass, p_code: code })),
    passportShare: async (pass, code, on) => must(await client().rpc("passport_share", { p_pass: pass, p_code: code, p_share: on })),
    vendorStats: async (token) => must(await client().rpc("vendor_stats", { p_token: token })),

    // drawing (admins)
    getSettings: async () => {
      const rows = must(await client().from("settings").select("key,value"));
      return Object.fromEntries(rows.map((r) => [r.key, r.value]));
    },
    setSettings: async (obj) => must(await client().from("settings").upsert(Object.entries(obj).map(([key, value]) => ({ key, value })))),
    listAttendees: async () => {
      const out = []; // page through: the API returns at most 1000 rows per request
      for (let from = 0; ; from += 1000) {
        const page = must(await client().from("attendees").select("*").order("name").range(from, from + 999));
        out.push(...page); if (page.length < 1000) return out;
      }
    },
    insertAttendees: async (rows) =>
      must(await client().from("attendees").upsert(rows, { onConflict: "reg_id", ignoreDuplicates: true }).select()),
    dailyCounts: async (day) => {
      const out = [];
      for (let from = 0; ; from += 1000) {
        const page = must(await client().from("daily_counts").select("*").eq("event_day", day).order("visits", { ascending: false }).range(from, from + 999));
        out.push(...page); if (page.length < 1000) return out;
      }
    },
    drawingCounts: async (day, beforeIso) => must(await client().rpc("drawing_counts", { p_day: day, p_before: beforeIso })),
    listWinners: async (day) =>
      must(await client().from("winners").select("id, event_day, attendee_id, prize, drawn_at, drawn_by, attendees(name, municipality, reg_id)")
        .eq("event_day", day).order("drawn_at"))
        .map((w) => ({ ...w, ...(w.attendees || {}) })),
    addWinner: async (row) => {
      const { error } = await client().from("winners").insert(row);
      if (error && error.code === "23505") throw new Error("They've already won a prize today.");
      if (error) throw new Error(error.message);
    },
    removeWinner: async (id) => must(await client().from("winners").delete().eq("id", id)),
    updateAttendee: async (id, patch) => must(await client().from("attendees").update(patch).eq("id", id).select().single()),
    addStaffStamp: async (attendeeId, vendorId, day, email) => {
      const rows = must(await client().from("stamps").upsert(
        { attendee_id: attendeeId, vendor_id: vendorId, event_day: day, source: "staff", added_by: email },
        { onConflict: "attendee_id,vendor_id,event_day", ignoreDuplicates: true }).select());
      return rows.length ? "added" : "already";
    },
  };

  /* ------------------------------- DEMO -------------------------------- */
  const KEY = "omag50-vendor-intake-demo";
  const CODES = ["KNSRGF", "ER3FT8", "QUH8KJ"];
  const localDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const newCode = () => Array.from({ length: 6 }, () => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[Math.floor(Math.random() * 31)]).join("");
  const seedPassport = (db) => {
    db.settings = db.settings || { threshold: 8, flag_seconds: 20,
      stamp_days: [localDay(), "2027-06-01", "2027-06-02", "2027-06-03", "2027-06-04"] };
    db.attendees = db.attendees || [
      ["1001", "Jordan Smith", "Edmond", "jordan@example.com"], ["1002", "Alex Rivera", "Enid", "alex@example.com"],
      ["1003", "Casey Lee", "Norman", null], ["1004", "Morgan Hill", "Tulsa", "morgan@example.com"],
    ].map(([reg_id, name, municipality, email], i) => ({ id: "att-" + i, reg_id, name, municipality, email, eligible: true, pass_token: "pass" + reg_id }));
    db.stamps = db.stamps || [];
    db.winners = db.winners || [];
    if (db.settings.cutoff_minutes == null) db.settings.cutoff_minutes = 60;
    db.vendors.forEach((v, i) => { if (!v.booth_code) v.booth_code = CODES[i] || newCode(); });
    return db;
  };
  const seed = () => ({
    locked: false,
    vendors: [
      ["Acme Pipe & Supply", "Dana Ortiz", "dana@example.com", "14"],
      ["Prairie Utility Services", "Ken Abbott", "ken@example.com", "7"],
      ["RedDirt Software", "Alicia Ngo", "alicia@example.com", "22"],
    ].map(([company, contact_name, contact_email, booth], i) => ({
      id: "demo-" + i, token: ["demo14", "demo07", "demo22"][i], company, contact_name, contact_email, booth,
      short_name: null, blurb: null, website: null, category: null, lead_email: null, logo_data: null,
      status: "not_started", submitted_at: null, approved_at: null, approved_by: null,
      updated_at: new Date().toISOString(),
    })),
  });
  const load = () => { let db; try { db = JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { db = seed(); } return seedPassport(db); };
  const store = (db) => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* demo only */ } };
  const pub = (v, locked) => ({
    company: v.company, booth: v.booth, short_name: v.short_name, blurb: v.blurb, website: v.website,
    category: v.category, lead_email: v.lead_email || v.contact_email, logo_data: v.logo_data,
    status: v.status, locked,
  });
  const wait = (x) => new Promise((r) => setTimeout(() => r(x), 250));

  const demo = {
    vendorGet: async (token) => { const db = load(); const v = db.vendors.find((x) => x.token === token); return wait(v ? pub(v, db.locked) : null); },
    vendorSubmit: async (token, f) => {
      const db = load();
      if (db.locked) throw new Error("Editing is closed. Please contact OMAG to make a change.");
      const v = db.vendors.find((x) => x.token === token);
      if (!v) throw new Error("This link is not valid.");
      const t = (s) => (s && s.trim()) || null;
      Object.assign(v, {
        short_name: t(f.short_name), blurb: t(f.blurb), website: t(f.website), category: t(f.category),
        lead_email: t(f.lead_email) && f.lead_email.trim().toLowerCase(), logo_data: f.logo_data || v.logo_data,
        status: "submitted", submitted_at: new Date().toISOString(), approved_at: null, approved_by: null,
        updated_at: new Date().toISOString(),
      });
      store(db); return wait(pub(v, db.locked));
    },
    signIn: async () => wait({}),
    signOut: async () => { sessionStorage.removeItem(KEY + "-admin"); },
    currentAdmin: async () => (sessionStorage.getItem(KEY + "-admin") ? { email: "demo@omag.org" } : null),
    listVendors: async () => wait(load().vendors.slice().sort((a, b) => a.company.localeCompare(b.company))),
    updateVendor: async (id, patch) => {
      const db = load(); const v = db.vendors.find((x) => x.id === id);
      Object.assign(v, patch, { updated_at: new Date().toISOString() }); store(db); return wait(v);
    },
    insertVendors: async (rows) => {
      const db = load();
      const made = rows.map((r) => ({
        id: "demo-" + Math.random().toString(36).slice(2), token: Math.random().toString(36).slice(2, 14),
        short_name: null, blurb: null, website: null, category: null, lead_email: null, logo_data: null,
        status: "not_started", submitted_at: null, approved_at: null, approved_by: null,
        updated_at: new Date().toISOString(), booth_code: newCode(), ...r,
      }));
      db.vendors.push(...made); store(db); return wait(made);
    },
    deleteVendor: async (id) => { const db = load(); db.vendors = db.vendors.filter((x) => x.id !== id); store(db); return wait(); },
    getLocked: async () => load().locked,
    setLocked: async (on) => { const db = load(); db.locked = on; store(db); },

    boothCard: async (code) => { const v = load().vendors.find((x) => x.booth_code === String(code).trim().toUpperCase() && x.status === "approved"); return wait(v ? card(v) : null); },
    passportGet: async (pass) => {
      const db = load(), a = db.attendees.find((x) => x.pass_token === pass); if (!a) return wait(null);
      const d = localDay();
      return wait({ name: a.name, municipality: a.municipality, day: d, open: db.settings.stamp_days.includes(d), threshold: db.settings.threshold,
        stamps: db.stamps.filter((s) => s.attendee_id === a.id && s.event_day === d).map((s) => {
          const v = db.vendors.find((x) => x.id === s.vendor_id) || {};
          return { code: v.booth_code, short_name: v.short_name, booth: v.booth, logo_data: v.logo_data, at: s.stamped_at, shared: s.shared_contact };
        }) });
    },
    passportStamp: async (pass, code) => {
      const db = load(), d = localDay(), a = db.attendees.find((x) => x.pass_token === pass);
      if (!a) throw new Error("This passport isn't recognized. Scan your badge again.");
      const v = db.vendors.find((x) => x.booth_code === String(code).trim().toUpperCase() && x.status === "approved");
      if (!v) throw new Error("That booth code isn't active.");
      let status = "closed";
      if (db.settings.stamp_days.includes(d)) {
        const mine = db.stamps.filter((s) => s.attendee_id === a.id && s.event_day === d);
        if (mine.some((s) => s.vendor_id === v.id)) status = "repeat";
        else {
          const flagged = mine.some((s) => Date.now() - Date.parse(s.stamped_at) < db.settings.flag_seconds * 1000);
          db.stamps.push({ attendee_id: a.id, vendor_id: v.id, event_day: d, stamped_at: new Date().toISOString(), source: "scan", shared_contact: false, flagged });
          status = "stamped"; store(db);
        }
      }
      return wait({ status, card: card(v), threshold: db.settings.threshold,
        count: db.stamps.filter((s) => s.attendee_id === a.id && s.event_day === d).length });
    },
    passportUndo: async (pass, code) => {
      const db = load(), d = localDay(), a = db.attendees.find((x) => x.pass_token === pass), v = db.vendors.find((x) => x.booth_code === code);
      if (!a || !v) return false;
      const before = db.stamps.length;
      db.stamps = db.stamps.filter((s) => !(s.attendee_id === a.id && s.vendor_id === v.id && s.event_day === d && s.source === "scan" && Date.now() - Date.parse(s.stamped_at) < 60000));
      store(db); return before !== db.stamps.length;
    },
    passportShare: async (pass, code, on) => {
      const db = load(), d = localDay(), a = db.attendees.find((x) => x.pass_token === pass), v = db.vendors.find((x) => x.booth_code === code);
      const s = a && v && db.stamps.find((x) => x.attendee_id === a.id && x.vendor_id === v.id && x.event_day === d);
      if (s) { s.shared_contact = on; store(db); } return Boolean(s);
    },
    vendorStats: async (token) => {
      const db = load(), v = db.vendors.find((x) => x.token === token); if (!v) return wait(null);
      const d = localDay(), mine = db.stamps.filter((s) => s.vendor_id === v.id), days = {};
      mine.forEach((s) => (days[s.event_day] = (days[s.event_day] || 0) + 1));
      return wait({ code: v.booth_code, today: d, visits_today: mine.filter((s) => s.event_day === d).length, visits_total: mine.length,
        by_day: Object.keys(days).sort().map((day) => ({ day, visits: days[day] })),
        leads: mine.filter((s) => s.shared_contact).map((s) => { const a = db.attendees.find((x) => x.id === s.attendee_id) || {};
          return { name: a.name, municipality: a.municipality, email: a.email, at: s.stamped_at }; }).reverse() });
    },

    getSettings: async () => wait({ ...load().settings }),
    setSettings: async (obj) => { const db = load(); Object.assign(db.settings, obj); store(db); return wait(); },
    listAttendees: async () => wait(load().attendees.slice().sort((a, b) => a.name.localeCompare(b.name))),
    insertAttendees: async (rows) => {
      const db = load(), have = new Set(db.attendees.map((a) => a.reg_id));
      const made = rows.filter((r) => !have.has(r.reg_id)).map((r) => ({ id: "att-" + Math.random().toString(36).slice(2),
        pass_token: Math.random().toString(36).slice(2, 14), eligible: true, ...r }));
      db.attendees.push(...made); store(db); return wait(made);
    },
    dailyCounts: async (day) => {
      const db = load(), by = {};
      db.stamps.filter((s) => s.event_day === day).forEach((s) => {
        const a = db.attendees.find((x) => x.id === s.attendee_id); if (!a) return;
        const r = by[a.id] = by[a.id] || { event_day: day, attendee_id: a.id, reg_id: a.reg_id, name: a.name, municipality: a.municipality,
          eligible: a.eligible, visits: 0, flagged: 0, staff_added: 0, last_stamp: null };
        r.visits++; if (s.flagged) r.flagged++; if (s.source === "staff") r.staff_added++;
        if (!r.last_stamp || s.stamped_at > r.last_stamp) r.last_stamp = s.stamped_at;
      });
      return wait(Object.values(by).sort((a, b) => b.visits - a.visits));
    },
    drawingCounts: async (day, beforeIso) => {
      const db = load(), by = {}, cut = Date.parse(beforeIso);
      db.stamps.filter((s) => s.event_day === day && Date.parse(s.stamped_at) <= cut).forEach((s) => {
        const a = db.attendees.find((x) => x.id === s.attendee_id); if (!a) return;
        const r = by[a.id] = by[a.id] || { attendee_id: a.id, reg_id: a.reg_id, name: a.name, municipality: a.municipality, eligible: a.eligible,
          visits: 0, flagged: 0, staff_added: 0, last_stamp: null, won: db.winners.some((w) => w.event_day === day && w.attendee_id === a.id) };
        r.visits++; if (s.flagged) r.flagged++; if (s.source === "staff") r.staff_added++;
        if (!r.last_stamp || s.stamped_at > r.last_stamp) r.last_stamp = s.stamped_at;
      });
      return wait(Object.values(by));
    },
    listWinners: async (day) => {
      const db = load();
      return wait(db.winners.filter((w) => w.event_day === day).map((w) => ({ ...w, ...(db.attendees.find((a) => a.id === w.attendee_id) || {}), id: w.id })));
    },
    addWinner: async (row) => {
      const db = load();
      if (db.winners.some((w) => w.event_day === row.event_day && w.attendee_id === row.attendee_id)) throw new Error("They've already won a prize today.");
      db.winners.push({ id: "win-" + Math.random().toString(36).slice(2), drawn_at: new Date().toISOString(), ...row }); store(db); return wait();
    },
    removeWinner: async (id) => { const db = load(); db.winners = db.winners.filter((w) => w.id !== id); store(db); return wait(); },
    updateAttendee: async (id, patch) => { const db = load(); const a = db.attendees.find((x) => x.id === id); Object.assign(a, patch); store(db); return wait(a); },
    addStaffStamp: async (attendeeId, vendorId, day, email) => {
      const db = load();
      if (db.stamps.some((s) => s.attendee_id === attendeeId && s.vendor_id === vendorId && s.event_day === day)) return "already";
      db.stamps.push({ attendee_id: attendeeId, vendor_id: vendorId, event_day: day, stamped_at: new Date().toISOString(),
        source: "staff", added_by: email, shared_contact: false, flagged: false });
      store(db); return wait("added");
    },
  };
  function card(v) {
    return { code: v.booth_code, booth: v.booth, short_name: v.short_name, blurb: v.blurb, website: v.website, category: v.category, logo_data: v.logo_data };
  }
  if (!LIVE) demo.signIn = async () => { sessionStorage.setItem(KEY + "-admin", "1"); return wait({}); };

  // CSV / pasted-from-Excel parsing shared by the admin pages
  function parseCSV(text) {
    const delim = text.includes("\t") ? "\t" : ",";
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch; }
      else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ""; }
      else if (ch === "\n" || ch === "\r") { if (ch === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((c) => c.trim()));
  }
  // A leading = + - @ would run as a formula in Excel, so it gets an apostrophe.
  const csvCell = (s) => { s = s == null ? "" : String(s); if (/^[=+\-@]/.test(s)) s = "'" + s; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

  window.PassportAPI = { LIVE, CATEGORIES, LIMITS, validate, parseCSV, csvCell, ...(LIVE ? live : demo) };
})();
