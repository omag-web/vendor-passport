// ─────────────────────────────────────────────────────────────
// OMAG 50 Wall — shared config
// The wall uses the same Supabase project and staff logins as the rest of the
// OMAG 50 site (../config.js). The tables are in supabase/schema.sql, part 9.
// Adjust the wording and settings below as needed. Every wall page reads from here.
// ─────────────────────────────────────────────────────────────

export const EVENT = {
  eventLine1: "OMAG 50: Risk, Resilience & The Road Ahead",
  eventLine2: "OKANA Resort, Oklahoma City · June 2–4, 2027",
  wallTitle: "OMAG 50 Wall",

  // Logo for the dark headers. Path is relative to the site root.
  logo: "images/omag50-logo-dark-bg.webp",
  prompt: "Shout out your city or town, share a photo, or say what resilience means to you.",

  // Public URL of the posting page (index.html). Leave "" to auto-detect
  // from wherever wall.html is hosted. Set it if you use a short link
  // like https://link.omag.org/omag50-wall so the QR and on-screen text match.
  postUrl: "",

  maxLength: 200,   // characters per post (must match supabase/schema.sql, part 9)

  // Wall display: one post at a time in the spotlight, everything else
  // drifting in two columns. New approved posts jump into the spotlight.
  spotlightSeconds: 15, // how long each post stays in the spotlight
  driftSpeed: 22,       // column drift speed once the columns fill up (pixels per second)
  wallPool: 60,         // how many recent approved posts the wall cycles through
  cooldownSeconds: 30,  // per-phone wait between posts

  // Photos are resized and compressed on the phone before upload, then
  // stored with the post. Keep these modest: each post must stay under 1 MB.
  photoMaxSide: 1200,    // longest edge in pixels
  photoMaxBytes: 650000, // target size of the encoded photo (must stay under the 900,000 limit in schema.sql)

  // Moderator page highlights posts containing these. Nothing is auto-rejected:
  // a flagged post is just marked and skipped by "Approve all unflagged."
  // Matching is whole-word, so "ass" won't flag "class" or "pass". Phrases
  // ("screw you") and censored spellings ("f*ck") work too.
  // A human still reviews every post.
  flagWords: [
    // Profanity
    "damn", "dammit", "damnit", "goddamn", "hell", "crap",
    "shit", "shitty", "bullshit", "horseshit",
    "fuck", "fucks", "fucking", "fuckin", "fucked", "fucker", "fuckers",
    "motherfucker", "motherfucking", "wtf", "stfu", "af",
    // Crude
    "ass", "asses", "asshole", "assholes", "badass", "bastard", "bastards",
    "piss", "pissed", "pissing", "dick", "dicks", "dickhead",
    "prick", "pricks", "nutsack", "douche", "douchebag",
    // Insults
    "bitch", "bitches", "stupid", "idiot", "idiots", "moron", "morons",
    "dumbass", "jackass", "loser", "losers", "retard", "retarded",
    "dipshit", "shithead", "scumbag", "piece of shit",
    // Sexual / explicit
    "horny", "porn", "porno", "sex", "sexy", "sexting", "nude", "nudes",
    "boobs", "tits", "titties", "penis", "vagina", "pussy", "cum", "semen",
    "blowjob", "handjob", "masturbate", "masturbation", "orgasm",
    // Censored spellings
    "fck", "fuk", "fuq", "f*ck", "f**k", "sh*t", "s**t", "b*tch", "b**ch",
    "a**hole", "a-hole", "d*ck",
    // Hostile phrases
    "sucks", "screw you", "fuck you", "shut up", "go to hell"
  ]
};
