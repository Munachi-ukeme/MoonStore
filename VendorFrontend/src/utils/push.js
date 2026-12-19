import { getPushPublicKey } from "../api/api";
import { isInstalled, isIphone } from "./installApp";

const WAIT_MS = 8000;

// where this phone stands:
// "granted" (on), "ask" (can be turned on), "denied" (blocked in settings),
// "ios_install" (iPhone only allows it from the home screen), "unsupported" (this browser cannot)
export const getPushStatus = () => {
    if (isIphone() && !isInstalled()) return "ios_install";

    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return "unsupported";
    }

    if (Notification.permission === "granted") return "granted";
    if (Notification.permission === "denied") return "denied";
    return "ask";
};

// the browser wants the public key as bytes
const keyToBytes = (base64) => {
    const padded = `${base64}${"=".repeat((4 - (base64.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
    const raw = window.atob(padded);
    return Uint8Array.from(raw, (char) => char.charCodeAt(0));
};

const getRegistration = () =>
    Promise.race([
        navigator.serviceWorker.ready,
        new Promise((resolve) => setTimeout(() => resolve(null), WAIT_MS)),
    ]);

// asks permission if needed, makes the phone's subscription and hands it to saveFn (which saves it on the server).
// Returns { error } when something went wrong
export const enablePush = async (saveFn) => {
    try {
        if (getPushStatus() === "denied") return { error: "Notifications are blocked for MoonStore on this phone." };

        const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
        if (permission !== "granted") return { error: "Notifications were not allowed." };

        const registration = await getRegistration();
        if (!registration) return { error: "The app is still loading. Please try again in a moment." };

        const keyData = await getPushPublicKey();
        if (keyData.error) return { error: keyData.error };

        const options = { userVisibleOnly: true, applicationServerKey: keyToBytes(keyData.key) };

        let subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
            subscription = await registration.pushManager.subscribe(options);
        }

        const saved = await saveFn(subscription.toJSON());
        if (saved.error) return { error: saved.error };

        return { ok: true };
    } catch (err) {
        return { error: "Could not turn on notifications. Please try again." };
    }
};