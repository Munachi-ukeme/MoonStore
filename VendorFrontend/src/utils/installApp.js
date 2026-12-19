import { getInstallPrompt, clearInstallPrompt } from "./installPrompt";

// true when MoonStore is opened from the phone's home screen (installed)
export const isInstalled = () =>
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

export const isIphone = () =>
    /iphone|ipad|ipod/i.test(window.navigator.userAgent) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);

// where this phone stands:
// "installed" (opened from the home screen), "prompt" (one tap installs it), "iphone" (needs Add to Home Screen),
// "none" (this browser cannot install it)
export const getInstallState = () => {
    if (isInstalled()) return "installed";
    if (getInstallPrompt()) return "prompt";
    if (isIphone()) return "iphone";
    return "none";
};

// shows the browser's own install popup. Returns true when the person agreed
export const runInstall = async () => {
    const offer = getInstallPrompt();
    if (!offer) return false;

    offer.prompt();
    const choice = await offer.userChoice;
    clearInstallPrompt();

    return choice.outcome === "accepted";
};