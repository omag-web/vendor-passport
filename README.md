# OMAG 50 · Vendor Passport

The **OMAG 50th** conference app (June 2–4, 2027, OKANA Resort, Oklahoma City): schedule, map, exhibitors,
the digital vendor passport and daily drawings, the Innovation Challenge ballot, and the shout-out wall,
plus the staff pages that run them. The same pages ship as the iPhone/iPad and Android app (see
[Phone apps](#phone-apps)).

Live at **https://omag50.vercel.app** (Vercel, deploys every push to `main`) and on GitHub Pages at
omag-web.github.io/vendor-passport. Static files only, no build step, with Supabase as the database.

- `index.html`: **the conference app** attendees open (omag50.vercel.app). Schedule (by day, track filters,
  "My schedule" stars kept on the phone, "Now" highlight in Oklahoma time), map (SVG floor plan),
  exhibitors (approved vendor cards), and their passport. Installs to the home screen (`manifest.webmanifest`). If the connection drops it shows the
  last copy saved on the phone. Add `?now=2027-06-02T10:45` to the address to preview a moment of the event.
- `sessions.html` (admin): the schedule. Edit, add, duplicate, delete, show or hide items, and import sessions
  from a spreadsheet. A breakout block ("Breakout 1") disappears from the app once sessions starting at the same
  time are added. The program was filled from the OMAG 50 Conference Working Plan (`js/agenda-seed.js`).
- `helpdesk.html` (admin): registration and help desk. Find an attendee and show their passport QR to scan, add
  walk-ins, move a passport to a new phone, see today's stamps, add a visit the vendor confirms, and remove an
  attendee (their passport stops working and their visits and vote are deleted).
- `vote.html` + `ballot.html` (admin): the Innovation Challenge ballot. One vote per eligible attendee (the same
  "can't win" flag as the drawing excludes staff and vendors), only while staff have voting open, with an
  optional timer. Staff enter finalists, open and close voting, watch results (numbers can be hidden), show the
  voting QR full screen, enter paper ballots by registration number, and clear practice votes. The app shows a
  "Voting is open" banner to anyone who hasn't voted.
- `screen.html` (admin, on the projector at the daily closings): shows how many passports qualified and the
  prizes won so far; when staff click Draw on the Drawing page, names spin and land on the winner, and
  awarding the prize (to the winner or an alternate who's present) updates it. Press F for full screen. Winners
  also appear in the app's Passport tab as first name and last initial (`winners_public`).
- **Without signal:** `sw.js` keeps a copy of the attendee pages on the phone (the network is always tried
  first, so deploys show up at once). A scan with no signal is saved on the phone with its time
  (`js/offline.js`) and sent when the phone reconnects, through `passport_stamp_at`, which accepts it at the
  scanned time if that's no more than 6 hours old and not in the future. The Drawing page tags these "sent later".
- **Add to calendar** (`js/ics.js`): My schedule exports starred sessions plus the keynotes and daily closings as
  one calendar file; each session's details can add that one session. Times are written in Oklahoma time.
- `paths.html` (admin, from the Schedule page): suggested paths, such as "Police chiefs". Tick the sessions and
  Risk Labs on each path (overlaps are flagged). Shown paths appear on the app's Schedule tab, where one tap adds
  the whole path to My schedule.
- `staff.html`: the staff starting page.
- `vendor.html?v=<token>`: the vendor's private page. They fill in their card (with a live preview), and during
  the event the same page shows their visit counts and the attendees who shared their contact.
- `passport.html`: what every booth QR code opens. Stamps the attendee's passport and shows the vendor's card.
  Before the event, or on a phone with no passport yet, it shows the card only.
- `admin.html`: staff sign in, add a vendor with the form or import a list (paste, or drop a CSV or Excel file:
  column names are matched loosely), copy the mail-merge list, review and approve cards, lock editing.
- **Importing files** (`js/filedrop.js`): every import box (Vendors, Schedule, Drawing → Attendees) takes a
  dragged or chosen CSV or Excel file. Excel is read with SheetJS, loaded only when needed; the rows land in the
  box so the usual check and preview run before anything is saved.
- `privacy.html` and `support.html`: the privacy policy and help page the app stores link to.
- `review.html` (noindex): the page App Review testers use. It works with the App Review Test Booth and the
  #0000 test attendee (see [After a store review](#after-a-store-review)).
- `signs.html` (admin): print one table tent per approved vendor, with its permanent QR code and six-letter code.
- `draw.html` (admin): the daily drawing. Who qualified each day, flagged scans, a random draw with alternates,
  adding a visit by hand, importing attendees, and the rules (booths per day, stamp days).
- `supabase/schema.sql`: tables, security rules and the functions the public pages call.
- `native/`: the phone apps (Capacitor). See [Phone apps](#phone-apps).

## Clickable prototype

`prototype/index.html` is a self-contained mockup of the attendee passport and the big-screen drawing (sample data,
no database). Open it directly or at `/prototype/` on GitHub Pages.

## Try it without a database

Leave `config.js` empty and open the pages: they run in **demo mode** with sample vendors kept in your browser.

- `vendor.html?v=demo14` (also `demo07`, `demo22`)
- `admin.html`: sign in with anything

Serve the folder over http for the best results (`npx serve .` or `python3 -m http.server`), or use GitHub Pages.

## Set up for real

1. **Supabase project.** Create one (or reuse the omag-web account). In **SQL Editor → New query**, paste
   `supabase/schema.sql` and run it.
2. **Staff logins.** In **Authentication → Users → Add user**, create a user with email and password for each staff
   member (turn on "Auto confirm"). Then in the SQL editor:
   ```sql
   insert into public.admins (user_id, email)
   select id, email from auth.users where email = 'mburleson@omag.org';
   ```
   Under **Authentication → Providers → Email**, turn off "Allow new users to sign up" so only people you add can
   sign in.
3. **Keys.** Copy the Project URL and the publishable key (`sb_publishable_…`, or the older `anon` key) from **Project Settings → API Keys** into `config.js`.
   The anon key is designed to be public. The database rules keep vendor data private: vendors can only read and
   change their own row through their token, and only staff on the `admins` list can see the table.
4. **Publish.** Push to `omag-web/vendor-passport` and turn on GitHub Pages (Settings → Pages → Deploy from branch,
   `main`, root).
5. **Vercel (optional, same files).** In Vercel: **Add New → Project → Import** `omag-web/vendor-passport`,
   Framework Preset **Other**, no build command, output directory left blank. Every push to `main` deploys.
   `vercel.json` adds security headers and keeps the admin and vendor pages out of search engines. Keep
   `trailingSlash: true` in it: without it `/wall/` stops loading.
   Both hosts can run at once against the same database. Vendor links follow the address admin is opened on.
   **Pull request previews on Vercel use the live database**, so treat them as live.
6. **Booth QR address.** Every booth QR code opens `https://omag50.vercel.app/passport.html` (`PASSPORT_URL` in
   `config.js`), whichever host the sign page is printed from. Signs can't change once printed, so keep the
   `omag50` project name on Vercel. The Booth signs page shows the address the QR codes open.

### Updating an existing database

`schema.sql` is safe to run again, and is written in numbered parts. Parts 1–9 are applied in production.
A database change goes in as the next numbered part at the end of the file; paste just that part into the
SQL editor and run it. Running the whole file on an older database adds what's missing and deletes nothing.

Functions that use pgcrypto (`gen_random_bytes`) need `set search_path = public, extensions`, because Supabase
keeps pgcrypto in the `extensions` schema.

## Running intake

1. **Import vendors** in `admin.html`: paste from Excel with the header row
   `company, contact_name, contact_email, booth`. Each vendor gets a private link.
2. **Copy mail-merge list** and paste it into Excel. Mail merge from Outlook with the `link` column:
   "Please complete your Vendor Passport card by [date]."
3. Review the **Needs review** tab. Edit if needed, then **Save & approve**. Only approved cards show to attendees.
   A vendor who edits an approved card sends it back to review.
4. About a week out, **Copy reminder list** for vendors who haven't started.
5. A few days before the event, turn on **Lock editing**.

## What vendors enter

| Field | Rule |
|---|---|
| Display name | Up to 24 characters, used on the booth sign and passport stamp |
| Logo | PNG, JPG, WebP or SVG; resized in the browser to a 256 px square |
| What you offer | Up to 160 characters |
| Website | Must start with `https://` |
| Category | One of the fixed list in `schema.sql` |
| Lead email | Where opted-in attendee contacts go |

Vendor text is always displayed as plain text, never HTML.

## Booths, stamps and the drawing

- **Booth codes.** Every vendor gets a permanent six-character code (no 0/O or 1/I/L). The sign's QR code opens
  `passport.html?b=CODE`, and the code is printed under it for typing in by hand. It is separate from the
  vendor's private link, so a photo of a sign gives no one access to their page. Set `PASSPORT_URL` in
  `config.js` before printing: signs can't be changed once printed.
- **One stamp per booth per day** is a unique key in the database, so repeat scans can't add visits however
  they arrive. Counts reset each day by date (Oklahoma time).
- **Flagged scans.** Two different booths stamped closer together than the flag setting (20 seconds by default)
  are kept but marked, for staff to check before announcing a winner.
- **Stamp days.** Scans outside the listed days show the vendor card without stamping.
- **Attendees** come from the registration export (Drawing page → Attendees). Each gets a private passport
  token. A test passport link can be copied from the Drawing page.
- **Manual backup.** Staff can add a verified visit on the Drawing page; it's marked "by hand".
- **Drawings.** Several a day, one prize each. The pool for a drawing is everyone with enough booths by the
  cutoff (1 hour before the drawing time by default), minus anyone marked "can't win" (OMAG staff, vendors) and
  anyone who already won that day: the `winners` table allows one prize per person per day. Must be present to
  win: call the winner, then alternates in order, and award the prize to the first one there.

## Phone apps

`native/` wraps the attendee pages as **OMAG 50th** for iPhone, iPad and Android with Capacitor 9
(`@capacitor/barcode-scanner`, `@capacitor/haptics`). The app ID `org.omag.roadahead` is permanent: never change
it. `native/scripts/build-www.mjs` copies the attendee pages into `native/www`, so site changes reach the next
build. Staff pages, the wall and the big screens stay on the website. Details: [native/README.md](native/README.md).

| Workflow | What it does |
| --- | --- |
| `ios.yml` (iPhone app) | Check build on every app change. Run it by hand with **upload** to sign and send a build to TestFlight. |
| `android.yml` (Android app) | Check build on every app change. Run it by hand for a signed `.aab` (versionCode = run number). |
| `android-check.yml` | Starts the app on an emulator and saves screenshots. |

Signing keys live only in GitHub Secrets. Apple releases are manual; Google Play uses managed publishing.

### After a store review

Once a build is approved: turn off **Test today**, delete the **App Review Test Booth** and the **#0000** test
attendee. Add them back before the next submission so reviewers can stamp a passport.

## Still to build

- Matching the badge's existing QR code to an attendee, with a check that stops one person claiming another's
  passport (waiting on a sample badge scan and the registration export columns). It goes in the "other" branch
  of `QRScan.read` in `js/scan.js`.
- Moving the full prototype design onto `passport.html` (pass flip, big-screen drawing)
- Frozen daily snapshot for the drawing and the big-screen display

## OMAG 50 Wall (shout-outs on the TV screens)

Lives in `wall/`. Same Supabase project and staff logins as everything else; run
`supabase/schema.sql` part 9 once.

| Page | Who | Address |
| --- | --- | --- |
| `wall/` | Attendees post a shout-out or photo (the QR on the TV points here) | https://omag50.vercel.app/wall/ |
| `wall-moderate.html` | Staff approve, reject, remove: the "Wall" tab in staff admin | https://omag50.vercel.app/wall-moderate.html |
| `wall/wall.html` | The TV page. Add it to ProPresenter as a web page | https://omag50.vercel.app/wall/wall.html |

Add `?clear=1` to the TV address to use ProPresenter's background, `?fs=0` to hide the full-screen button.
Wording, timing and the flagged-word list are in `wall/config.js`. Every post waits for a person to approve it;
posts with a photo, a link or a flagged word are never approved by "Approve all unflagged".
