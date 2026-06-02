/**
 * Notification service — sends native OS notifications via Tauri plugin.
 * Falls back to the Web Notification API when running in a browser.
 */

let tauriNotification: typeof import("@tauri-apps/plugin-notification") | null = null;

// Dynamically import the Tauri notification plugin (only works in Tauri context)
async function getTauriNotification() {
  if (tauriNotification) return tauriNotification;
  try {
    tauriNotification = await import("@tauri-apps/plugin-notification");
    return tauriNotification;
  } catch {
    return null;
  }
}

/**
 * Request notification permission.
 * Returns true if permission is granted.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  const tauri = await getTauriNotification();
  if (tauri) {
    let perm = await tauri.isPermissionGranted();
    if (!perm) {
      const result = await tauri.requestPermission();
      perm = result === "granted";
    }
    return perm;
  }
  // Fallback: Web Notification API
  if ("Notification" in window) {
    if (Notification.permission === "granted") return true;
    const result = await Notification.requestPermission();
    return result === "granted";
  }
  return false;
}

/**
 * Send a native OS notification.
 */
export async function sendNotification(title: string, body?: string): Promise<void> {
  const tauri = await getTauriNotification();
  if (tauri) {
    const granted = await requestNotificationPermission();
    if (granted) {
      await tauri.sendNotification({ title, body: body ?? "" });
    }
    return;
  }
  // Fallback: Web Notification API
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification(title, { body: body ?? "" });
  }
}

// ── Reminder scheduler ────────────────────────────────────────

interface ScheduledReminder {
  id: string;
  timeout: ReturnType<typeof setTimeout>;
}

const activeReminders = new Map<string, ScheduledReminder>();

/**
 * Schedule a reminder notification for a specific date/time.
 * @param id  Unique identifier (e.g. block position or node id)
 * @param date  ISO date string (YYYY-MM-DD)
 * @param time  Time string (HH:MM)
 * @param label  Display label for the notification
 */
export function scheduleReminder(
  id: string,
  date: string,
  time: string,
  label: string,
): void {
  // Cancel any existing reminder with same id
  cancelReminder(id);

  const target = new Date(`${date}T${time}:00`);
  const now = new Date();
  const delayMs = target.getTime() - now.getTime();

  if (delayMs <= 0) {
    // Already past — fire immediately
    sendNotification("Motion Reminder", `${label} — ${date} at ${time}`);
    return;
  }

  const timeout = setTimeout(() => {
    sendNotification("Motion Reminder", `${label} — ${date} at ${time}`);
    activeReminders.delete(id);
  }, delayMs);

  activeReminders.set(id, { id, timeout });
}

/**
 * Cancel a previously scheduled reminder.
 */
export function cancelReminder(id: string): void {
  const existing = activeReminders.get(id);
  if (existing) {
    clearTimeout(existing.timeout);
    activeReminders.delete(id);
  }
}
