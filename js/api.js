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
  };

  /* ------------------------------- DEMO -------------------------------- */
  const KEY = "omag50-vendor-intake-demo";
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
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || seed(); } catch (e) { return seed(); } };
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
        updated_at: new Date().toISOString(), ...r,
      }));
      db.vendors.push(...made); store(db); return wait(made);
    },
    deleteVendor: async (id) => { const db = load(); db.vendors = db.vendors.filter((x) => x.id !== id); store(db); return wait(); },
    getLocked: async () => load().locked,
    setLocked: async (on) => { const db = load(); db.locked = on; store(db); },
  };
  if (!LIVE) demo.signIn = async () => { sessionStorage.setItem(KEY + "-admin", "1"); return wait({}); };

  window.PassportAPI = { LIVE, CATEGORIES, LIMITS, validate, ...(LIVE ? live : demo) };
})();
