// Electron shell for Windows, macOS and Linux. Loads the built PWA from ./app.
const { app, BrowserWindow, shell, session } = require("electron");
const path = require("path");

function createWindow() {
  const win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 380, minHeight: 600,
    title: "CafeNest", backgroundColor: "#2A1A12", autoHideMenuBar: true,
    icon: path.join(__dirname, "app", "icon-512.png"),
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  win.loadFile(path.join(__dirname, "app", "index.html"));
  // Guest menu links open in a new CafeNest window; everything else (WhatsApp, payment links) in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("file:")) return { action: "allow", overrideBrowserWindowOptions: { width: 430, height: 880, autoHideMenuBar: true, backgroundColor: "#FBF6EE" } };
    shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("file:")) { e.preventDefault(); shell.openExternal(url); } });
}

// CafeNest needs no camera, microphone or location access.
function permissions() {
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
}

if (!app.requestSingleInstanceLock()) app.quit();
app.whenReady().then(() => { permissions(); createWindow(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
