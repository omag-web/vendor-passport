// Runs only inside the iPhone/iPad app (added by scripts/build-www.mjs).
// Gives the pages a native QR scanner and light haptics, and marks the page as the app.
(function () {
  const cap = window.capacitorExports;
  const isApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  if (!cap || !isApp) return;
  document.documentElement.classList.add("in-app");

  const Scanner = cap.registerPlugin("CapacitorBarcodeScanner");
  const Haptics = cap.registerPlugin("Haptics");
  const StatusBar = cap.registerPlugin("StatusBar");
  Promise.resolve().then(() => StatusBar.setStyle({ style: "LIGHT" })).catch(() => {}); // dark text on the paper background

  window.RoadAheadNative = {
    // Resolves with the code's text, or null if the person cancels.
    async scan(hint) {
      try {
        const r = await Scanner.scanBarcode({ hint: 0 /* QR code */, scanInstructions: hint || "", scanButton: false, cameraDirection: 1, scanOrientation: 1 });
        const text = r && r.ScanResult ? String(r.ScanResult) : null;
        if (text) Promise.resolve().then(() => Haptics.notification({ type: "SUCCESS" })).catch(() => {});
        return text;
      } catch (e) {
        return null; // cancelled or camera not allowed
      }
    },
  };
})();
