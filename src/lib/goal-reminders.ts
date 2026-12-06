import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

const REMINDER_SETTINGS_KEY = "reademption:goal-reminder-settings";
const LEGACY_REMINDERS_ENABLED_KEY = "reademption:goal-reminders-enabled";
const REMINDER_DATA_KEY = "reademptionGoalReminder";
const ANDROID_CHANNEL_ID = "reading-goal-reminders";
const SCHEDULE_DAYS = 7;
const MAX_SCHEDULED_REMINDERS = 60;
const MIN_START_HOUR = 6;
const MAX_END_HOUR = 22;
const INTERVAL_OPTIONS = [1, 2, 3, 4, 6];

export type GoalReminderSchedule = {
  startHour: number;
  endHour: number;
  intervalHours: number;
};

export type GoalReminderSettings = GoalReminderSchedule & {
  enabled: boolean;
};

export const DEFAULT_GOAL_REMINDER_SETTINGS: GoalReminderSettings = {
  enabled: false,
  startHour: 9,
  endHour: 21,
  intervalHours: 3,
};

let handlerConfigured = false;

function getNotifications(): typeof Notifications | null {
  if (Platform.OS !== "ios" && Platform.OS !== "android") {
    return null;
  }

  if (!handlerConfigured) {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: false,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
    handlerConfigured = true;
  }

  return Notifications;
}

function isValidSchedule(value: unknown): value is GoalReminderSchedule {
  if (
    typeof value !== "object" ||
    value === null ||
    !("startHour" in value) ||
    !("endHour" in value) ||
    !("intervalHours" in value)
  ) {
    return false;
  }

  return (
    typeof value.startHour === "number" &&
    Number.isInteger(value.startHour) &&
    value.startHour >= MIN_START_HOUR &&
    value.startHour < MAX_END_HOUR &&
    typeof value.endHour === "number" &&
    Number.isInteger(value.endHour) &&
    value.endHour > value.startHour &&
    value.endHour <= MAX_END_HOUR &&
    typeof value.intervalHours === "number" &&
    INTERVAL_OPTIONS.includes(value.intervalHours)
  );
}

function isValidSettings(value: unknown): value is GoalReminderSettings {
  return (
    typeof value === "object" &&
    value !== null &&
    "enabled" in value &&
    typeof value.enabled === "boolean" &&
    isValidSchedule(value)
  );
}

async function saveSettings(settings: GoalReminderSettings): Promise<void> {
  if (!isValidSettings(settings)) {
    throw new Error("Choose a valid reading reminder schedule.");
  }

  await AsyncStorage.setItem(REMINDER_SETTINGS_KEY, JSON.stringify(settings));
  await AsyncStorage.removeItem(LEGACY_REMINDERS_ENABLED_KEY);
}

async function prepareAndroidChannel(
  notifications: typeof Notifications,
): Promise<void> {
  if (Platform.OS === "android") {
    await notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: "Reading goal reminders",
      description: "Gentle reminders to work toward your daily reading goal.",
      importance: notifications.AndroidImportance.DEFAULT,
    });
  }
}

function hasNotificationPermission(
  permission: Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>,
  notifications: typeof Notifications,
): boolean {
  if (Platform.OS === "ios") {
    const status = permission.ios?.status;
    return (
      status === notifications.IosAuthorizationStatus.AUTHORIZED ||
      status === notifications.IosAuthorizationStatus.PROVISIONAL ||
      status === notifications.IosAuthorizationStatus.EPHEMERAL
    );
  }

  return permission.granted;
}

async function cancelScheduledGoalReminders(
  notifications: typeof Notifications,
): Promise<void> {
  const scheduled = await notifications.getAllScheduledNotificationsAsync();
  const reminders = scheduled.filter(
    (notification) => notification.content.data?.kind === REMINDER_DATA_KEY,
  );

  await Promise.all(
    reminders.map((notification) =>
      notifications.cancelScheduledNotificationAsync(notification.identifier),
    ),
  );
}

export async function getGoalReminderSettings(): Promise<GoalReminderSettings> {
  const stored = await AsyncStorage.getItem(REMINDER_SETTINGS_KEY);
  if (stored !== null) {
    const settings: unknown = JSON.parse(stored);
    if (!isValidSettings(settings)) {
      throw new Error("Saved reading reminder settings are invalid.");
    }
    return settings;
  }

  const legacyEnabled = await AsyncStorage.getItem(
    LEGACY_REMINDERS_ENABLED_KEY,
  );
  const settings = {
    ...DEFAULT_GOAL_REMINDER_SETTINGS,
    enabled: legacyEnabled === "true",
  };
  if (legacyEnabled !== null) {
    await saveSettings(settings);
  }
  return settings;
}

export async function updateGoalReminderSchedule(
  schedule: GoalReminderSchedule,
): Promise<GoalReminderSettings> {
  if (!isValidSchedule(schedule)) {
    throw new Error("Choose a valid reading reminder schedule.");
  }

  const settings = { ...(await getGoalReminderSettings()), ...schedule };
  await saveSettings(settings);
  return settings;
}

export async function enableGoalReminders(): Promise<boolean> {
  const notifications = getNotifications();
  if (!notifications) return false;

  const settings = await getGoalReminderSettings();
  await prepareAndroidChannel(notifications);
  let permission = await notifications.getPermissionsAsync();
  if (!hasNotificationPermission(permission, notifications)) {
    permission = await notifications.requestPermissionsAsync();
  }

  if (!hasNotificationPermission(permission, notifications)) {
    await saveSettings({ ...settings, enabled: false });
    await cancelScheduledGoalReminders(notifications);
    return false;
  }

  await saveSettings({ ...settings, enabled: true });
  return true;
}

export async function disableGoalReminders(): Promise<GoalReminderSettings> {
  const settings = { ...(await getGoalReminderSettings()), enabled: false };
  await saveSettings(settings);
  const notifications = getNotifications();
  if (notifications) {
    await cancelScheduledGoalReminders(notifications);
  }
  return settings;
}

export async function syncGoalReminders(input: {
  goalMinutes: number | null;
  minutesRead: number;
}): Promise<GoalReminderSettings> {
  const settings = await getGoalReminderSettings();
  const notifications = getNotifications();
  if (!notifications) return settings;

  if (!settings.enabled) {
    await cancelScheduledGoalReminders(notifications);
    return settings;
  }

  const permission = await notifications.getPermissionsAsync();
  if (!hasNotificationPermission(permission, notifications)) {
    const disabledSettings = { ...settings, enabled: false };
    await saveSettings(disabledSettings);
    await cancelScheduledGoalReminders(notifications);
    return disabledSettings;
  }

  if (input.goalMinutes === null) {
    await cancelScheduledGoalReminders(notifications);
    return settings;
  }

  await prepareAndroidChannel(notifications);
  await cancelScheduledGoalReminders(notifications);
  const now = new Date();
  const remindersPerDay =
    Math.floor(
      (settings.endHour - settings.startHour) / settings.intervalHours,
    ) + 1;
  const daysToSchedule = Math.min(
    SCHEDULE_DAYS,
    Math.floor(MAX_SCHEDULED_REMINDERS / remindersPerDay),
  );

  for (let dayOffset = 0; dayOffset < daysToSchedule; dayOffset += 1) {
    const day = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + dayOffset,
    );

    for (
      let hour = settings.startHour;
      hour <= settings.endHour;
      hour += settings.intervalHours
    ) {
      const reminderDate = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        hour,
      );
      if (
        reminderDate <= now ||
        (dayOffset === 0 && input.minutesRead >= input.goalMinutes)
      ) {
        continue;
      }

      await notifications.scheduleNotificationAsync({
        content: {
          title: "Time for a reading break",
          body: "Your daily reading goal is still waiting. A few pages can keep your streak going.",
          data: { kind: REMINDER_DATA_KEY },
        },
        trigger: {
          type: notifications.SchedulableTriggerInputTypes.DATE,
          date: reminderDate,
          ...(Platform.OS === "android"
            ? { channelId: ANDROID_CHANNEL_ID }
            : {}),
        },
      });
    }
  }

  return settings;
}

export function formatReminderHour(hour: number): string {
  const displayHour = hour % 12 || 12;
  return `${displayHour} ${hour < 12 ? "AM" : "PM"}`;
}
