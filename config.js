// Supabase connection for the Vendor Passport (Project Settings → API Keys in Supabase).
// The publishable key is meant to be public: the security rules in supabase/schema.sql keep the data safe.
// Never put the secret key (sb_secret_… / service_role) in this file.
// Clear both values to run the pages in DEMO mode (sample data kept in the browser only).
window.PASSPORT_CONFIG = {
  SUPABASE_URL: "https://voueyzgngdsnneydyqwy.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_gVZo-rUI63qPOTxYhC0fBQ_J0IOXxwM",
  // Optional: the public address of vendor.html, used when building vendor links.
  VENDOR_PAGE_URL: "https://omag-web.github.io/vendor-passport/vendor.html",
};
