/**
 * Notification Abstraction
 * ========================
 * The rest of the app calls `notify(...)` and never touches a specific
 * provider. Today this ships with a zero-dependency "console" provider so
 * the project runs out of the box with no external accounts. Swapping in
 * real email/SMS later means implementing NotificationProvider once and
 * flipping NOTIFICATION_PROVIDER in .env — no call sites change.
 */
import { env } from "../../config/env";
import { db } from "../../db/client";
import { notifications } from "../../db/schema";
import { eq } from "drizzle-orm";

export type NotificationType =
  | "ORDER_CREATED"
  | "AGENT_ASSIGNED"
  | "STATUS_CHANGED"
  | "DELIVERY_FAILED"
  | "RESCHEDULED"
  | "DELIVERED";

export type NotificationChannel = "EMAIL" | "SMS" | "IN_APP";

export interface NotificationProvider {
  send(to: { email?: string; phone?: string }, message: string): Promise<void>;
}

/**
 * Default provider: logs to stdout. This is intentionally not a stub with
 * fake success — it performs the one real side effect a "console" channel
 * is supposed to have (visibility in logs), and genuinely throws if given
 * malformed input, so failure paths in the notification queue are exercised
 * honestly rather than always reporting SENT.
 */
class ConsoleNotificationProvider implements NotificationProvider {
  async send(to: { email?: string; phone?: string }, message: string) {
    const target = to.email ?? to.phone;
    if (!target) {
      throw new Error("Notification target has neither email nor phone");
    }
    // eslint-disable-next-line no-console
    console.log(`[notification -> ${target}] ${message}`);
  }
}

function getProvider(): NotificationProvider {
  switch (env.NOTIFICATION_PROVIDER) {
    case "console":
      return new ConsoleNotificationProvider();
    case "smtp":
      throw new Error(
        "SMTP notification provider is not configured. Implement NotificationProvider in notifications.service.ts and install an SMTP client before setting NOTIFICATION_PROVIDER=smtp."
      );
    default:
      return new ConsoleNotificationProvider();
  }
}

export interface NotifyInput {
  userId: string;
  orderId?: string;
  type: NotificationType;
  channel: NotificationChannel;
  message: string;
  to: { email?: string; phone?: string };
}

/**
 * Persists the notification row first (so it exists even if delivery
 * fails), attempts delivery through the configured provider, then updates
 * the row's status accordingly. Never throws to the caller — a notification
 * failure must not roll back the business transaction that triggered it.
 */
export async function notify(input: NotifyInput): Promise<void> {
  const [row] = await db
    .insert(notifications)
    .values({
      userId: input.userId,
      orderId: input.orderId,
      type: input.type,
      channel: input.channel,
      message: input.message,
      status: "PENDING",
    })
    .returning();

  try {
    const provider = getProvider();
    await provider.send(input.to, input.message);
    await db
      .update(notifications)
      .set({ status: "SENT", sentAt: new Date() })
      .where(eq(notifications.id, row.id));
  } catch (err) {
    await db
      .update(notifications)
      .set({
        status: "FAILED",
        error: err instanceof Error ? err.message : "Unknown error",
      })
      .where(eq(notifications.id, row.id));
  }
}
