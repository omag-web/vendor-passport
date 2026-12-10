// Supabase connection for the Vendor Passport (Project Settings → API Keys in Supabase).
// The publishable key is meant to be public: the security rules in supabase/schema.sql keep the data safe.
// Never put the secret key (sb_secret_… / service_role) in this file.
// Clear both values to run the pages in DEMO mode (sample data kept in the browser only).
window.PASSPORT_CONFIG = {
  SUPABASE_URL: "https://voueyzgngdsnneydyqwy.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_gVZo-rUI63qPOTxYhC0fBQ_J0IOXxwM",
  // Vendor links use whichever address admin.html is opened on (GitHub Pages or Vercel).
  // Set this only to force one address, e.g. "https://passport.omag.org/vendor.html".
  VENDOR_PAGE_URL: "",
  // The ONE address printed in every booth QR code, whichever host the sign page is opened on.
  // Signs can't change once printed: set this to the final address (e.g. the Vercel custom domain)
  // before printing.
  PASSPORT_URL: "https://omag-web.github.io/vendor-passport/passport.html",
};
