// Calendar files (.ics) for sessions in the app. Times are Oklahoma time (America/Chicago),
// written with that time zone so a phone set to another zone still shows them right.
(function () {
  const VTIMEZONE = [
    "BEGIN:VTIMEZONE", "TZID:America/Chicago",
    "BEGIN:DAYLIGHT", "TZOFFSETFROM:-0600", "TZOFFSETTO:-0500", "TZNAME:CDT", "DTSTART:19700308T020000", "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU", "END:DAYLIGHT",
    "BEGIN:STANDARD", "TZOFFSETFROM:-0500", "TZOFFSETTO:-0600", "TZNAME:CST", "DTSTART:19701101T020000", "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU", "END:STANDARD",
    "END:VTIMEZONE",
  ];
  const esc = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  // Lines longer than 75 bytes are folded, as the format requires.
  function fold(line) {
    const out = []; let cur = "", bytes = 0;
    for (const ch of line) {
      const b = new TextEncoder().encode(ch).length;
      if (bytes + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; bytes = 0; }
      cur += ch; bytes += b;
    }
    out.push(cur);
    return out.join("\r\n ");
  }
  const stamp = () => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const local = (day, time) => `${day.replace(/-/g, "")}T${time.replace(":", "")}00`;

  function event(s) {
    const where = [s.room, "OKANA Resort, Oklahoma City"].filter(Boolean).join(", ");
    const about = [s.speakers ? "Speakers: " + s.speakers : null, s.description].filter(Boolean).join("\n\n");
    return ["BEGIN:VEVENT", `UID:${s.id}@omag50`, `DTSTAMP:${stamp()}`,
      `DTSTART;TZID=America/Chicago:${local(s.day, s.starts)}`, `DTEND;TZID=America/Chicago:${local(s.day, s.ends)}`,
      `SUMMARY:${esc(s.title)}`, `LOCATION:${esc(where)}`, about ? `DESCRIPTION:${esc(about)}` : null,
      // optional alerts: [{ before: minutes, text }]
      ...(s.alarms || []).flatMap((a) => ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(a.text || s.title)}`, `TRIGGER:-PT${Math.max(0, Math.round(a.before))}M`, "END:VALARM"]),
      "END:VEVENT"].filter(Boolean);
  }

  function build(sessions, name) {
    const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OMAG//OMAG 50 conference app//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
      `X-WR-CALNAME:${esc(name || "OMAG 50")}`, ...VTIMEZONE];
    sessions.forEach((s) => lines.push(...event(s)));
    lines.push("END:VCALENDAR");
    return lines.map(fold).join("\r\n") + "\r\n";
  }

  // Hands the file to the phone: its calendar offers to add the events.
  function download(sessions, filename, name) {
    const blob = new Blob([build(sessions, name)], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  window.OMAG50Calendar = { build, download };
})();
