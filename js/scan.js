// In-page QR scanner for the passport: opens the phone's camera in a full-screen view
// and returns the first QR code it reads. Uses the browser's own detector where there is
// one (Android Chrome) and the jsQR library elsewhere (iPhone), loaded only when needed.
//   const text = await QRScan.open({ title: "Scan your badge", hint: "..." });  // null if cancelled
//   QRScan.read(text) -> { pass } | { booth } | { other }
(function () {
  const JSQR = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js";
  let jsqrLoading = null;
  const loadJsQR = () => jsqrLoading || (jsqrLoading = new Promise((ok, no) => {
    if (window.jsQR) return ok();
    const s = document.createElement("script"); s.src = JSQR; s.onload = ok; s.onerror = () => { jsqrLoading = null; no(new Error("scanner")); };
    document.head.appendChild(s);
  }));

  const css = `
  .qrscan { position: fixed; inset: 0; z-index: 100; background: #0d1520; color: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: max(20px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom)); font-family: Inter, system-ui, sans-serif; }
  .qrscan h2 { font: 400 30px/1.1 "Instrument Serif", Georgia, serif; margin: 0 0 6px; text-align: center; }
  .qrscan p { margin: 0 0 18px; font-size: 14px; color: rgba(255,255,255,.75); text-align: center; max-width: 320px; line-height: 1.45; }
  .qrscan .view { position: relative; width: min(78vw, 340px); aspect-ratio: 1; border-radius: 28px; overflow: hidden; background: #000; }
  .qrscan video { width: 100%; height: 100%; object-fit: cover; display: block; }
  .qrscan .frame { position: absolute; inset: 14%; border-radius: 18px; box-shadow: 0 0 0 2000px rgba(0,0,0,.35); outline: 3px solid #d9bf8c; }
  .qrscan .msg { min-height: 20px; margin: 16px 0 0; font-size: 14px; color: #f3d9a4; text-align: center; max-width: 320px; }
  .qrscan button { margin-top: 18px; min-height: 48px; padding: 0 28px; border-radius: 24px; border: 0; background: #fff; color: #131416; font: 600 16px Inter, system-ui, sans-serif; cursor: pointer; }`;

  function open({ title = "Scan", hint = "" } = {}) {
    // Inside the iPhone/iPad app: the phone's own scanner (native/shell/native.js).
    if (window.RoadAheadNative) return window.RoadAheadNative.scan(hint || title);
    return new Promise(async (resolve) => {
      if (!document.getElementById("qrscan-css")) { const st = document.createElement("style"); st.id = "qrscan-css"; st.textContent = css; document.head.appendChild(st); }
      const wrap = document.createElement("div"); wrap.className = "qrscan"; wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-label", title);
      wrap.innerHTML = `<h2></h2><p></p><div class="view"><video playsinline muted autoplay></video><div class="frame"></div></div><div class="msg" role="status"></div><button type="button">Cancel</button>`;
      wrap.querySelector("h2").textContent = title; wrap.querySelector("p").textContent = hint;
      document.body.appendChild(wrap);
      const video = wrap.querySelector("video"), msg = wrap.querySelector(".msg"), btn = wrap.querySelector("button");
      let stream = null, timer = null, done = false;
      const finish = (v) => {
        if (done) return; done = true; clearTimeout(timer);
        if (stream) stream.getTracks().forEach((t) => t.stop());
        wrap.remove(); removeEventListener("keydown", onKey); resolve(v);
      };
      const onKey = (e) => { if (e.key === "Escape") finish(null); };
      addEventListener("keydown", onKey);
      btn.addEventListener("click", () => finish(null));
      btn.focus();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        msg.textContent = "This browser can't open the camera. Use your phone's camera app to scan instead."; btn.textContent = "Close"; return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      } catch (e) {
        msg.textContent = e && e.name === "NotAllowedError"
          ? "Camera access is off for this page. Allow it in your browser or phone settings, or use your phone's camera app to scan."
          : "The camera didn't start. Use your phone's camera app to scan instead.";
        btn.textContent = "Close"; return;
      }
      if (done) { stream.getTracks().forEach((t) => t.stop()); return; }
      video.srcObject = stream;
      try { await video.play(); } catch (e) { /* autoplay with muted+playsinline normally works */ }

      let detect;
      try {
        if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("qr_code")) {
          const bd = new BarcodeDetector({ formats: ["qr_code"] });
          detect = async () => { const r = await bd.detect(video); return r.length ? r[0].rawValue : null; };
        }
      } catch (e) { /* fall back to jsQR */ }
      if (!detect) {
        try { await loadJsQR(); } catch (e) { msg.textContent = "The scanner didn't load. Check your signal, or use your phone's camera app."; return; }
        const c = document.createElement("canvas"), ctx = c.getContext("2d", { willReadFrequently: true });
        detect = async () => {
          const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return null;
          const side = Math.min(w, h, 720), sx = (w - Math.min(w, h)) / 2, sy = (h - Math.min(w, h)) / 2;
          c.width = c.height = side; ctx.drawImage(video, sx, sy, Math.min(w, h), Math.min(w, h), 0, 0, side, side);
          const r = window.jsQR(ctx.getImageData(0, 0, side, side).data, side, side, { inversionAttempts: "dontInvert" });
          return r ? r.data : null;
        };
      }
      const tick = async () => {
        if (done) return;
        try { const v = await detect(); if (v) { if (navigator.vibrate) navigator.vibrate(40); return finish(v); } } catch (e) { /* keep trying */ }
        timer = setTimeout(tick, 160);
      };
      tick();
    });
  }

  // What a scanned code means for the passport.
  function read(text) {
    const t = String(text || "").trim();
    try {
      const u = new URL(t, location.href);
      const p = u.searchParams.get("p"), b = u.searchParams.get("b");
      if (/^https?:$/.test(u.protocol) && /passport\.html$/.test(u.pathname) && (p || b)) {
        if (p) return { pass: p, booth: b ? b.trim().toUpperCase() : null };
        return { booth: b.trim().toUpperCase() };
      }
    } catch (e) { /* not a link */ }
    if (/^[A-Z2-9]{6}$/i.test(t)) return { booth: t.toUpperCase() };
    // Registration badges: matched here once we've seen what the badge QR holds.
    return { other: t };
  }

  window.QRScan = { open, read };
})();
