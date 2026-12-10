// OMAG 50 program, from the Conference Working Plan (Dec 2026). Used to fill a new database
// (supabase/schema.sql part 4 is generated from this list) and the demo mode.
// After that, the schedule is edited on sessions.html, not here.
window.OMAG50 = {
  days: [
    { date: "2027-06-02", name: "Wednesday", short: "Wed", theme: "Risk", focus: "Law enforcement and emergency management" },
    { date: "2027-06-03", name: "Thursday", short: "Thu", theme: "Resilience", focus: "HR and public works" },
    { date: "2027-06-04", name: "Friday", short: "Fri", theme: "Road Ahead", focus: "Technology, AI and future municipal needs" },
  ],
  tracks: [
    { name: "HR / Legal", room: "Cypress", color: "#1b2a40" },
    { name: "Public Safety", room: "Dogwood", color: "#a8823f" },
    { name: "Public Works", room: "Loblolly", color: "#4f7a6a" },
    { name: "Leadership / Administration", room: "Redbud", color: "#7a5a8c" },
  ],
  kinds: {
    keynote: "Keynote", session: "Session", lab: "Risk Lab", block: "Breakouts", meal: "Meal",
    vendor_break: "Vendor break", closing: "Closing", challenge: "Innovation Challenge", evening: "Evening", general: "General",
  },
  rooms: ["Sunrise Ballroom", "Sunset Ballroom", "Cypress", "Dogwood", "Loblolly", "Redbud",
    "Oklahoma River Boardroom", "Red River Boardroom", "Prefunction"],
  // [day, start, end, kind, track, room, title, description, speakers, published]
  seed: [
    ["2027-06-02", "08:00", "09:00", "meal", null, "Sunrise Ballroom", "Continental breakfast", null, null, true],
    ["2027-06-02", "08:00", "09:00", "challenge", null, "Oklahoma River Boardroom", "Innovation Challenge presentations", "Five 10-minute presentation appointments for selected municipalities.", null, true],
    ["2027-06-02", "09:00", "10:00", "keynote", null, "Sunrise Ballroom", "Keynote: Bill Tackett on Risk", null, "Bill Tackett", true],
    ["2027-06-02", "10:00", "10:30", "vendor_break", null, "Sunset Ballroom", "Vendor break", "Time in the exhibit hall, with no sessions running against it.", null, true],
    ["2027-06-02", "10:30", "11:15", "block", null, null, "Breakout 1", "One 45-minute session in each track room.", null, true],
    ["2027-06-02", "10:30", "12:00", "lab", "Public Safety", "Sunrise Ballroom", "Public Safety / Law Enforcement Risk Lab", "A 90-minute simulation at team tables. Choose this or two breakout sessions.", null, true],
    ["2027-06-02", "11:25", "12:10", "block", null, null, "Breakout 2", "One 45-minute session in each track room.", null, true],
    ["2027-06-02", "12:15", "13:15", "meal", null, "Sunrise Ballroom", "Lunch", null, null, true],
    ["2027-06-02", "13:15", "14:00", "block", null, null, "Breakout 3", "One 45-minute session in each track room.", null, true],
    ["2027-06-02", "13:15", "14:45", "lab", "Public Safety", "Sunrise Ballroom", "Emergency Management Risk Lab", "A severe weather tabletop at team tables. Choose this or two breakout sessions.", null, true],
    ["2027-06-02", "14:10", "14:55", "block", null, null, "Breakout 4", "One 45-minute session in each track room.", null, true],
    ["2027-06-02", "14:55", "15:25", "vendor_break", null, "Sunset Ballroom", "Vendor break", "Time in the exhibit hall, with no sessions running against it.", null, true],
    ["2027-06-02", "15:25", "16:00", "closing", null, "Sunrise Ballroom", "Day closing", "Takeaways, the anniversary feature, announcements and the vendor passport drawings.", null, true],
    ["2027-06-02", "18:00", "20:00", "evening", null, null, "Riverside Risk Rendezvous", "Heavy appetizers, drinks and entertainment.", null, false],

    ["2027-06-03", "08:00", "09:00", "meal", null, "Sunrise Ballroom", "Continental breakfast", null, null, true],
    ["2027-06-03", "08:00", "09:00", "challenge", null, "Oklahoma River Boardroom", "Innovation Challenge presentations", "The remaining five presentation appointments.", null, true],
    ["2027-06-03", "09:00", "10:00", "keynote", null, "Sunrise Ballroom", "Keynote: Amy Downs on Resilience", null, "Amy Downs", true],
    ["2027-06-03", "10:00", "10:25", "vendor_break", null, "Sunset Ballroom", "Vendor break", "Time in the exhibit hall, with no sessions running against it.", null, true],
    ["2027-06-03", "10:25", "11:10", "block", null, null, "Breakout 5", "One 45-minute session in each track room.", null, true],
    ["2027-06-03", "10:25", "11:55", "lab", "HR / Legal", "Sunrise Ballroom", "HR / Workforce Risk Lab", "An employee lifecycle exercise at team tables. Choose this or two breakout sessions.", null, true],
    ["2027-06-03", "11:20", "12:05", "block", null, null, "Breakout 6", "One 45-minute session in each track room.", null, true],
    ["2027-06-03", "12:10", "13:40", "meal", null, "Sunrise Ballroom", "Innovation Challenge finale and anniversary awards lunch", "Three finalists pitch, attendees vote on their phones, and the $10,000 winner is announced.", null, true],
    ["2027-06-03", "13:40", "14:25", "block", null, null, "Breakout 7", "One 45-minute session in each track room.", null, true],
    ["2027-06-03", "13:40", "15:10", "lab", "Public Works", "Sunrise Ballroom", "Public Works Risk Lab", "A sewer, utility or infrastructure disruption scenario at team tables. Choose this or two breakout sessions.", null, true],
    ["2027-06-03", "14:35", "15:20", "block", null, null, "Breakout 8", "One 45-minute session in each track room.", null, true],
    ["2027-06-03", "15:20", "15:45", "vendor_break", null, "Sunset Ballroom", "Vendor break", "Time in the exhibit hall, with no sessions running against it.", null, true],
    ["2027-06-03", "15:45", "16:00", "closing", null, "Sunrise Ballroom", "Day closing", "Announcements and the vendor passport drawings.", null, true],

    ["2027-06-04", "08:00", "09:00", "meal", null, "Sunrise Ballroom", "Continental breakfast", null, null, true],
    ["2027-06-04", "09:00", "10:00", "keynote", null, "Sunrise Ballroom", "Keynote: Ann Gergen on the Road Ahead", null, "Ann Gergen", true],
    ["2027-06-04", "10:00", "10:30", "vendor_break", null, "Sunset Ballroom", "Vendor break", "Time in the exhibit hall, with no sessions running against it.", null, true],
    ["2027-06-04", "10:30", "11:15", "block", null, null, "Breakout 9", "One 45-minute session in each track room.", null, true],
    ["2027-06-04", "10:30", "12:00", "lab", null, "Sunrise Ballroom", "Technology / AI Risk Lab", "Guided municipal AI tasks, then an incident to work through at team tables. Choose this or two breakout sessions.", null, true],
    ["2027-06-04", "11:25", "12:10", "block", null, null, "Breakout 10", "One 45-minute session in each track room.", null, true],
    ["2027-06-04", "12:15", "13:15", "meal", null, "Sunrise Ballroom", "Lunch", null, null, true],
    ["2027-06-04", "13:15", "13:35", "general", null, "Sunrise Ballroom", "Reflection and municipal action planning", null, null, true],
    ["2027-06-04", "13:35", "14:00", "closing", null, "Sunrise Ballroom", "Final closing", "Vendor passport drawings, acknowledgments and next steps.", null, true],
  ],
};
