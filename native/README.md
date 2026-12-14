# The Road Ahead: iPhone, iPad and Android app

The attendee pages of this site (schedule, map, exhibitors, passport, vote, privacy, help)
wrapped as a native app with [Capacitor](https://capacitorjs.com). The website is unchanged;
`scripts/build-www.mjs` copies those pages into `www/` and adds two app-only scripts
(`js/capacitor.js` and `shell/native.js`, which gives the pages the iPhone's own QR scanner).

- App name on the home screen: **Road Ahead** · Bundle ID: `org.omag.roadahead`
- Builds run on a GitHub-hosted Mac: `.github/workflows/ios.yml`. No Mac needed.
- Staff pages, the wall and the big screens stay on the website.

## Building

Every push to `main` that changes the app runs a **check build** (no signing).

To send a build to **TestFlight**: GitHub → Actions → **iPhone app** → Run workflow (Upload checked).
It needs four repository secrets, listed at the top of the workflow file: `APPLE_TEAM_ID`,
`ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (an App Store Connect API key with the Admin role,
so Xcode can manage signing). The app record must exist in App Store Connect first
(Apps → + → New App, bundle ID `org.omag.roadahead`). Build numbers come from the run number.

## Changing it

- Content changes to the site pages flow into the next build automatically.
- App settings: `capacitor.config.json`, `ios/App/App/Info.plist` (camera message, orientation).
- Version shown in the App Store: `MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj`.
- Icon and launch screen: replace `resources/icon-only.png` (1024×1024) and `resources/splash.png`,
  then `npm run icons` (Node 24).
- Locally (Node 24): `npm ci && npm run sync`.

## Android

`android/` is the same app for Android (application ID `org.omag.roadahead`), built on GitHub's
Linux machines by `.github/workflows/android.yml`: a check build on every app change, and a signed
`.aab` for Google Play from Actions → **Android app** → Run workflow (download it from the run's
Artifacts). Signing uses the upload key in the secrets `ANDROID_KEYSTORE_B64` and
`ANDROID_KEYSTORE_PASSWORD`; Google Play holds the real app-signing key. Android icons:
`resources/icon-foreground.png` + `icon-background.png`, then
`npx capacitor-assets generate --android --assetPath resources`.
