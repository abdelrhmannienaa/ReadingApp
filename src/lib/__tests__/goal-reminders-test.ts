import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";

import {
  DEFAULT_GOAL_REMINDER_SETTINGS,
  enableGoalReminders,
  getGoalReminderSettings,
  syncGoalReminders,
  updateGoalReminderSchedule,
} from "@/lib/goal-reminders";

jest.mock("@react-native-async-storage/async-storage", () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
  },
}));

jest.mock("expo-notifications", () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  AndroidImportance: { DEFAULT: 3 },
  IosAuthorizationStatus: {
    AUTHORIZED: 2,
    PROVISIONAL: 3,
    EPHEMERAL: 4,
  },
  SchedulableTriggerInputTypes: {
    CALENDAR: "calendar",
    DAILY: "daily",
    DATE: "date",
  },
}));

const SETTINGS_KEY = "reademption:goal-reminder-settings";
const LEGACY_ENABLED_KEY = "reademption:goal-reminders-enabled";
const mockStorageGet = AsyncStorage.getItem as jest.Mock;
const mockStorageSet = AsyncStorage.setItem as jest.Mock;
const mockRequestPermissions = Notifications.requestPermissionsAsync as jest.Mock;
const mockGetPermissions = Notifications.getPermissionsAsync as jest.Mock;
const mockGetScheduled =
  Notifications.getAllScheduledNotificationsAsync as jest.Mock;
const mockCancel = Notifications.cancelScheduledNotificationAsync as jest.Mock;
const mockSchedule = Notifications.scheduleNotificationAsync as jest.Mock;

describe("daily goal reminders", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 0, 15, 8));
    mockStorageGet.mockResolvedValue(
      JSON.stringify({ ...DEFAULT_GOAL_REMINDER_SETTINGS, enabled: true }),
    );
    mockGetPermissions.mockResolvedValue({
      granted: true,
      status: "granted",
      ios: { status: Notifications.IosAuthorizationStatus.AUTHORIZED },
    });
    mockRequestPermissions.mockResolvedValue({
      granted: true,
      status: "granted",
      ios: { status: Notifications.IosAuthorizationStatus.AUTHORIZED },
    });
    mockGetScheduled.mockResolvedValue([]);
    mockSchedule.mockResolvedValue("scheduled-reminder");
  });

  afterEach(() => jest.useRealTimers());

  test("requests permission before enabling reminders", async () => {
    mockGetPermissions.mockResolvedValue({
      granted: false,
      status: "undetermined",
      ios: {
        status: Notifications.IosAuthorizationStatus.NOT_DETERMINED,
      },
    });

    await expect(enableGoalReminders()).resolves.toBe(true);

    expect(mockRequestPermissions).toHaveBeenCalledTimes(1);
    expect(mockStorageSet).toHaveBeenCalledWith(
      SETTINGS_KEY,
      JSON.stringify({ ...DEFAULT_GOAL_REMINDER_SETTINGS, enabled: true }),
    );
  });

  test("schedules daytime reminders for the next seven days while incomplete", async () => {
    await expect(
      syncGoalReminders({ goalMinutes: 30, minutesRead: 10 }),
    ).resolves.toEqual({
      ...DEFAULT_GOAL_REMINDER_SETTINGS,
      enabled: true,
    });

    expect(mockSchedule).toHaveBeenCalledTimes(35);
    expect(
      mockSchedule.mock.calls
        .slice(0, 5)
        .map(([request]) => request.trigger.date.getHours()),
    ).toEqual([9, 12, 15, 18, 21]);
  });

  test("cancels today's reminders and schedules future days after the goal is met", async () => {
    mockGetScheduled.mockResolvedValue([
      {
        identifier: "goal-reminder",
        content: { data: { kind: "reademptionGoalReminder" } },
      },
      { identifier: "unrelated", content: { data: { kind: "other" } } },
    ]);

    await expect(
      syncGoalReminders({ goalMinutes: 30, minutesRead: 30 }),
    ).resolves.toEqual({
      ...DEFAULT_GOAL_REMINDER_SETTINGS,
      enabled: true,
    });

    expect(mockCancel).toHaveBeenCalledTimes(1);
    expect(mockCancel).toHaveBeenCalledWith("goal-reminder");
    expect(mockSchedule).toHaveBeenCalledTimes(30);
    expect(mockSchedule.mock.calls[0][0].trigger.date.getDate()).toBe(16);
  });

  test("loads saved reminder preferences", async () => {
    await expect(getGoalReminderSettings()).resolves.toEqual({
      ...DEFAULT_GOAL_REMINDER_SETTINGS,
      enabled: true,
    });
  });

  test("migrates the previous opt-in setting to the new preferences", async () => {
    mockStorageGet
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce("true");

    await expect(getGoalReminderSettings()).resolves.toEqual({
      ...DEFAULT_GOAL_REMINDER_SETTINGS,
      enabled: true,
    });
    expect(mockStorageSet).toHaveBeenCalledWith(
      SETTINGS_KEY,
      JSON.stringify({ ...DEFAULT_GOAL_REMINDER_SETTINGS, enabled: true }),
    );
    expect(mockStorageGet).toHaveBeenNthCalledWith(2, LEGACY_ENABLED_KEY);
  });

  test("rejects invalid saved reminder preferences", async () => {
    mockStorageGet.mockResolvedValueOnce(
      JSON.stringify({
        ...DEFAULT_GOAL_REMINDER_SETTINGS,
        intervalHours: 5,
      }),
    );

    await expect(getGoalReminderSettings()).rejects.toThrow(
      "Saved reading reminder settings are invalid.",
    );
  });

  test("saves a custom schedule and uses its times and interval", async () => {
    await updateGoalReminderSchedule({
      startHour: 8,
      endHour: 12,
      intervalHours: 2,
    });

    expect(mockStorageSet).toHaveBeenCalledWith(
      SETTINGS_KEY,
      JSON.stringify({
        ...DEFAULT_GOAL_REMINDER_SETTINGS,
        enabled: true,
        startHour: 8,
        endHour: 12,
        intervalHours: 2,
      }),
    );

    mockStorageGet.mockResolvedValueOnce(
      JSON.stringify({
        ...DEFAULT_GOAL_REMINDER_SETTINGS,
        enabled: true,
        startHour: 8,
        endHour: 12,
        intervalHours: 2,
      }),
    );
    await syncGoalReminders({ goalMinutes: 30, minutesRead: 0 });
    expect(mockSchedule).toHaveBeenCalledTimes(20);
    expect(
      mockSchedule.mock.calls
        .slice(0, 2)
        .map(([request]) => request.trigger.date.getHours()),
    ).toEqual([10, 12]);
  });

  test("keeps dense schedules within the pending notification limit", async () => {
    mockStorageGet.mockResolvedValueOnce(
      JSON.stringify({
        ...DEFAULT_GOAL_REMINDER_SETTINGS,
        enabled: true,
        startHour: 6,
        endHour: 22,
        intervalHours: 1,
      }),
    );

    await syncGoalReminders({ goalMinutes: 30, minutesRead: 0 });

    expect(mockSchedule).toHaveBeenCalledTimes(48);
    expect(mockSchedule.mock.calls.length).toBeLessThanOrEqual(60);
  });
});
