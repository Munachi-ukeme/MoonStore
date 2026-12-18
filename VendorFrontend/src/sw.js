import { precacheAndRoute, cleanupOutdatedCaches, createHandlerBoundToURL } from "workbox-precaching";
import { NavigationRoute, registerRoute } from "workbox-routing";
import { clientsClaim } from "workbox-core";

// the app's own files are saved for fast loading
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);
registerRoute(new NavigationRoute(createHandlerBoundToURL("/index.html")));

// a new version of the app takes over at once
self.skipWaiting();
clientsClaim();

// the server sent a notification: show it like any normal phone notification
self.addEventListener("push", (event) => {
    let data = {};

    try {
        data = event.data ? event.data.json() : {};
    } catch (err) {
        data = {};
    }

    const title = typeof data.title === "string" && data.title ? data.title : "MoonStore";

    event.waitUntil(
        self.registration.showNotification(title, {
            body: typeof data.body === "string" ? data.body : "",
            icon: "/icon-192.png",
            badge: "/favicon.png",
            tag: typeof data.tag === "string" ? data.tag : "moonstore",
            renotify: true,
            data: { url: typeof data.url === "string" ? data.url : "/" },
        })
    );
});

// tapping it opens the right page: an open MoonStore window is reused, otherwise a new one opens
self.addEventListener("notificationclick", (event) => {
    event.notification.close();

    const target = new URL(event.notification.data && event.notification.data.url ? event.notification.data.url : "/", self.location.origin);

    // never open anything outside MoonStore
    if (target.origin !== self.location.origin) return;

    event.waitUntil(
        self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
            const open = windows.find((client) => new URL(client.url).origin === self.location.origin);

            if (open) {
                return open.focus().then((client) => (client && client.navigate ? client.navigate(target.href) : null));
            }

            return self.clients.openWindow(target.href);
        })
    );
});