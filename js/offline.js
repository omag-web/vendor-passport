// Scans made without signal. The phone keeps each one with the time it was scanned,
// then sends it (passport_stamp_at) once it's back online. Also keeps the last copy of
// the passport, so the page can show the count while offline.
(function () {
  const QUEUE = "omag50-queue", SNAP = "omag50-pass-snapshot";
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: kept for this visit only */ } };

  // The conference runs on Oklahoma time, whatever the phone is set to.
  function okDay(date) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" })
      .formatToParts(date || new Date()).map((x) => [x.type, x.value]));
    return `${p.year}-${p.month}-${p.day}`;
  }

  // A failure that means "no connection", as opposed to the server saying no.
  function isOffline(err) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
    const m = String((err && err.message) || err || "");
    return /failed to fetch|networkerror|network request failed|load failed|fetch failed|timed? ?out/i.test(m);
  }

  const queue = {
    list(pass) { return read(QUEUE, []).filter((q) => q.pass === pass); },
    has(pass, code, day) { return queue.list(pass).some((q) => q.code === code && q.day === day); },
    add(pass, code) {
      const at = new Date(), entry = { pass, code, at: at.toISOString(), day: okDay(at), share: false };
      const all = read(QUEUE, []); all.push(entry); write(QUEUE, all); return entry;
    },
    update(pass, code, day, patch) {
      write(QUEUE, read(QUEUE, []).map((q) => (q.pass === pass && q.code === code && q.day === day ? { ...q, ...patch } : q)));
    },
    remove(pass, code, day) { write(QUEUE, read(QUEUE, []).filter((q) => !(q.pass === pass && q.code === code && q.day === day))); },
  };

  // Send what's waiting. Stops at the first connection failure and tries again later.
  let running = null;
  function sync(API, pass) {
    if (running) return running;
    running = (async () => {
      const out = { sent: 0, dropped: [], offline: false };
      for (const q of queue.list(pass)) {
        try {
          const r = await API.passportStampAt(pass, q.code, q.at);
          if (q.share && r.status !== "closed") { try { await API.passportShare(pass, q.code, true); } catch (e) { /* the stamp still counts */ } }
          queue.remove(pass, q.code, q.day); out.sent++;
        } catch (err) {
          if (isOffline(err)) { out.offline = true; break; }
          queue.remove(pass, q.code, q.day); out.dropped.push({ code: q.code, reason: err.message });
        }
      }
      return out;
    })().finally(() => { running = null; });
    return running;
  }

  const snapshot = {
    get(pass) { const s = read(SNAP, null); return s && s.pass === pass ? s.data : null; },
    set(pass, data) { write(SNAP, { pass, data, at: Date.now() }); },
  };

  // Vendor cards saved by the app (index.html), for showing a booth while offline.
  function cachedCard(code) {
    const c = read("omag50-cache", null);
    return (c && c.vendors && c.vendors.find((v) => v.code === code)) || null;
  }

  window.PassportOffline = { okDay, isOffline, queue, sync, snapshot, cachedCard };

  // Keep the attendee pages available without signal.
  if ("serviceWorker" in navigator && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
