const APP_ICON = "/brand/icon%20logo.png.png";

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { body: event.data?.text() || "You have a new BharatGram notification." };
  }

  const title = payload.title || "BharatGram";
  const options = {
    body: payload.body || "You have a new notification.",
    icon: payload.icon || APP_ICON,
    badge: payload.badge || APP_ICON,
    tag: payload.tag || "bharatgram-activity",
    data: { url: payload.url || "/notifications" },
    renotify: Boolean(payload.renotify),
  };

  event.waitUntil((async () => {
    await self.registration.showNotification(title, options);
    if (self.navigator && "setAppBadge" in self.navigator) {
      await self.navigator.setAppBadge(1).catch(() => undefined);
    }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/notifications", self.location.origin).href;

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin && "focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    await self.clients.openWindow(target);
  })());
});

self.addEventListener("pushsubscriptionchange", (event) => {
  // The app re-synchronises the subscription when the user next opens it.
  event.waitUntil(self.registration.pushManager.getSubscription().then(() => undefined));
});
