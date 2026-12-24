export type BrowserNotificationPermission = NotificationPermission | 'unsupported';

export function getNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  if (Notification.permission === 'denied') {
    return 'denied';
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserNotification(
  title: string,
  options?: { body?: string; tag?: string }
): boolean {
  if (
    typeof window === 'undefined' ||
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }
  try {
    const notification = new Notification(title, {
      body: options?.body,
      tag: options?.tag,
      icon: '/pwa-192x192.png',
      badge: '/icon.svg',
      silent: false,
    });
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Focus may be restricted by browser/iframe policies
      }
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}
