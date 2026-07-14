export type NotificationSeverity = "info" | "warning" | "critical";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  href?: string;
  severity: NotificationSeverity;
  category: string;
  dismissible: boolean;
  at: string;
}

export interface NotificationsResponse {
  notifications: AppNotification[];
  unreadCount: number;
}

export function applyDismissals(
  notifications: AppNotification[],
  dismissedKeys: Set<string>
): AppNotification[] {
  return notifications.filter((n) => !dismissedKeys.has(n.id));
}
