# OMAG 50 · Vendor Passport

The digital vendor passport and daily raffles for OMAG's 50th anniversary conference. This first piece is
**vendor intake**: each vendor fills in the card attendees see when they scan the vendor's booth, and OMAG staff
review it.

- `vendor.html?v=<token>`: the vendor's private page. A form with a live preview of their card. The same link
  will later show their visit count and opted-in leads during the event.
- `admin.html`: staff sign in, import vendors, copy the mail-merge list, review and approve cards, and lock
  editing before the event.
- `supabase/schema.sql`: tables, security rules and the two functions vendors call.

Static files only (GitHub Pages), with Supabase as the database. No build step.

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
   `main`, root). Set `VENDOR_PAGE_URL` in `config.js` if the vendor page lives at a different address.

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

## Still to build

- Attendee passport (badge scan, booth stamps, Golden Passport)
- Booth QR codes and the printable table tent, generated from `vendors`
- Vendor live page (visit count, leads) on the same link
- Daily eligibility list, frozen snapshot and big-screen drawing
- Help desk tools (look up attendee, add a verified visit)

The approved cards are already exposed as the `vendor_cards` view for the passport to read.
