// The vendor card exactly as attendees will see it after scanning a booth.
// Every value is set as text (never HTML), so vendor input can't inject markup.
(function () {
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function safeUrl(u) {
    return typeof u === "string" && /^https:\/\/[^\s<>"]+$/i.test(u.trim()) ? u.trim() : null;
  }

  // v: { short_name, company, booth, category, blurb, website, logo_data }
  function renderCard(host, v) {
    host.textContent = "";
    const card = el("article", "vcard");
    const head = el("div", "vcard-head");
    const logo = el("div", "vcard-logo");
    if (v.logo_data && /^data:image\/(png|jpeg|webp);base64,/.test(v.logo_data)) {
      const img = el("img"); img.src = v.logo_data; img.alt = ""; logo.appendChild(img);
    } else {
      logo.appendChild(el("span", null, "Logo"));
    }
    const titles = el("div", "vcard-titles");
    titles.appendChild(el("h3", "vcard-name", v.short_name || v.company || "Your company"));
    const meta = ["Booth " + (v.booth || "—"), v.category].filter(Boolean).join(" · ");
    titles.appendChild(el("span", "vcard-meta", meta.toUpperCase()));
    head.append(logo, titles);
    card.appendChild(head);
    card.appendChild(el("p", "vcard-blurb", v.blurb || "A sentence about what you offer Oklahoma cities and towns."));
    const url = safeUrl(v.website);
    const a = el("a", "vcard-link", "Visit their website ↗");
    if (url) { a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; }
    else { a.setAttribute("aria-disabled", "true"); a.classList.add("off"); }
    card.appendChild(a);
    host.appendChild(card);
  }

  // Fits any image into a 256 px square (transparent padding) and returns a data: URL.
  function resizeLogo(file) {
    return new Promise((resolve, reject) => {
      if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) return reject(new Error("Use a PNG, JPG, WebP or SVG file."));
      if (file.size > 8 * 1024 * 1024) return reject(new Error("That file is over 8 MB. Try a smaller version."));
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const S = 256, c = document.createElement("canvas");
        c.width = S; c.height = S;
        const g = c.getContext("2d");
        const w = img.naturalWidth || S, h = img.naturalHeight || S;
        const k = Math.min((S - 16) / w, (S - 16) / h);
        g.imageSmoothingQuality = "high";
        g.drawImage(img, (S - w * k) / 2, (S - h * k) / 2, w * k, h * k);
        URL.revokeObjectURL(url);
        let out = c.toDataURL("image/webp", 0.9);
        if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/png");
        if (out.length > 300000) out = c.toDataURL("image/jpeg", 0.85);
        resolve(out);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("That image couldn't be read.")); };
      img.src = url;
    });
  }

  window.VendorCard = { renderCard, resizeLogo, safeUrl };
})();
