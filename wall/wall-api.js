// Data layer for the OMAG 50 Wall (wall/index.html, wall/wall.html and the staff Wall tab, wall-moderate.html).
// Uses the same Supabase project and staff sign-in as the rest of the site
// (../config.js). With config.js empty it runs in DEMO mode on localStorage.
(function () {
  const cfg = window.PASSPORT_CONFIG || {};
  const LIVE = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);

  let sb = null;
  const client = () => (sb || (sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)));
  const must = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  // Photos are fetched once per post and kept in memory.
  const imageCache = new Map();

  const live = {
    post: async (p) => must(await client().rpc("wall_post", {
      p_name: p.name || "", p_org: p.org || "", p_message: p.message || "", p_image: p.image || "",
    })),
    feed: async (limit) => must(await client().rpc("wall_feed", { p_limit: limit })),
    image: async (id) => {
      if (imageCache.has(id)) return imageCache.get(id);
      const data = must(await client().rpc("wall_image", { p_id: id }));
      if (data) imageCache.set(id, data);
      return data;
    },
    signIn: async (email, password) => must(await client().auth.signInWithPassword({ email, password })),
    signOut: async () => { await client().auth.signOut(); },
    currentAdmin: async () => {
      const { data } = await client().auth.getSession();
      const user = data.session && data.session.user;
      if (!user) return null;
      const ok = must(await client().rpc("is_admin"));
      return ok ? { email: user.email } : { email: user.email, notAdmin: true };
    },
    list: async (status, limit) => must(await client().rpc("wall_admin_list", { p_status: status, p_limit: limit })),
    setStatus: async (ids, status, email) => {
      const patch = { status };
      if (status === "approved") { patch.approved_at = new Date().toISOString(); patch.approved_by = email || null; }
      const done = must(await client().from("wall_posts").update(patch).in("id", ids).select("id"));
      if (done.length !== ids.length) throw new Error("Not every post saved. Check that this account is on the admins list.");
    },
    remove: async (ids) => {
      const gone = must(await client().from("wall_posts").delete().in("id", ids).select("id"));
      ids.forEach((id) => imageCache.delete(id));
      return gone.length;
    },
    removeAll: async () => {
      const gone = must(await client().from("wall_posts").delete().not("id", "is", null).select("id"));
      imageCache.clear();
      return gone.length;
    },
  };

  /* ------------------------------ DEMO ------------------------------ */
  const KEY = "omag50-wall-demo";
  const ADMIN = "omag50-vendor-intake-demo-admin"; // same demo staff sign-in as the other pages
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } };
  const store = (rows) => localStorage.setItem(KEY, JSON.stringify(rows));
  const wait = (v) => new Promise((r) => setTimeout(() => r(v), 120));
  const slim = (p) => ({ id: p.id, name: p.name, org: p.org, message: p.message, has_image: !!p.image_data,
    created_at: p.created_at, approved_at: p.approved_at });
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

  const demo = {
    post: async (p) => {
      const message = (p.message || "").trim();
      if (!message && !p.image) throw new Error("Write something or add a photo.");
      if (message.length > 200) throw new Error("Too long.");
      const rows = load();
      if (rows.filter((r) => r.status === "pending").length >= 500) return wait("busy");
      rows.push({ id: uuid(), name: (p.name || "").trim().slice(0, 40), org: (p.org || "").trim().slice(0, 60),
        message, image_data: p.image || null, status: "pending", created_at: new Date().toISOString(), approved_at: null });
      store(rows); return wait("ok");
    },
    feed: async (limit) => wait(load().filter((r) => r.status === "approved")
      .sort((a, b) => b.approved_at.localeCompare(a.approved_at)).slice(0, limit || 60).map(slim)),
    image: async (id) => { const r = load().find((x) => x.id === id); return wait(r ? r.image_data : null); },
    signIn: async (email, password) => {
      if (!email || !password) throw new Error("Email or password is incorrect.");
      sessionStorage.setItem(ADMIN, "1"); return wait({});
    },
    signOut: async () => { sessionStorage.removeItem(ADMIN); },
    currentAdmin: async () => (sessionStorage.getItem(ADMIN) ? { email: "demo@omag.org" } : null),
    list: async (status, limit) => {
      let rows = load().filter((r) => r.status === status);
      rows.sort(status === "approved" ? (a, b) => b.approved_at.localeCompare(a.approved_at) : (a, b) => a.created_at.localeCompare(b.created_at));
      return wait(rows.slice(0, limit || 200).map(slim));
    },
    setStatus: async (ids, status, email) => {
      const rows = load();
      rows.forEach((r) => {
        if (!ids.includes(r.id)) return;
        r.status = status;
        if (status === "approved") { r.approved_at = new Date().toISOString(); r.approved_by = email || null; }
      });
      store(rows); return wait();
    },
    remove: async (ids) => { const rows = load(); store(rows.filter((r) => !ids.includes(r.id))); return wait(rows.length - load().length); },
    removeAll: async () => { const n = load().length; store([]); return wait(n); },
  };

  window.WallAPI = Object.assign(LIVE ? live : demo, { LIVE });
})();
