self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "Bank Sampah DLH Sragen", body: event.data.text() };
  }
  const notif = data.notification || data;
  const title = notif.title || "Bank Sampah DLH Sragen";
  const body = notif.body || "Ada pembaruan baru di akun Anda.";
  const url = (data.data && data.data.url) || "/";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/logo-dlh.jpg",
      badge: "/logo-dlh.jpg",
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
