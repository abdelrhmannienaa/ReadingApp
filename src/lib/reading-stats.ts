// Pure helpers for the dashboard: no React and no database, just dates and sums.

// Used for days before the user has set a goal of their own.
export type GoalChange = { starts_on: string; minutes: number };

// The goal in effect on a given day. `goals` must be sorted oldest first.
export function goalOn(dayKey: string, goals: GoalChange[]): number | null {
  if (goals.length === 0) return null;

  let goal = goals[0].minutes;
  for (const change of goals) {
    if (change.starts_on > dayKey) break;
    goal = change.minutes;
  }
  return goal;
}

// A day counts as "exceeded" at 1.5x the goal. If any minute over the goal
// counted, "met" would only ever show on days of exactly 30 minutes.
const EXCEEDED_MULTIPLIER = 1.5;

export const GRID_WEEKS = 16;

export type DayStatus = "unmet" | "partial" | "met" | "exceeded";

export type GridDay = {
  key: string;
  minutes: number;
  status: DayStatus;
  isFuture: boolean;
};

// "YYYY-MM-DD" in the phone's time zone. toISOString() would give the UTC day,
// which puts evening reading in California on the wrong square.
export function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Build dates from calendar parts so daylight saving days don't throw this off.
function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export function daysAgoKey(today: Date, days: number): string {
  return toDateKey(addDays(today, -days));
}

export function sumMinutesByDay(
  sessions: { read_on: string; minutes: number }[],
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const session of sessions) {
    totals.set(
      session.read_on,
      (totals.get(session.read_on) ?? 0) + session.minutes,
    );
  }
  return totals;
}

export function getDayStatus(minutes: number, goal: number): DayStatus {
  if (minutes <= 0) return "unmet";
  if (minutes < goal) return "partial";
  if (minutes < goal * EXCEEDED_MULTIPLIER) return "met";
  return "exceeded";
}

// Returns 7 rows (Monday to Sunday), each with one square per week. The last
// column is the current week, so days later this week are marked as future.
export function buildHabitGrid(
  today: Date,
  minutesByDay: Map<string, number>,
  goals: GoalChange[],
  weeks: number = GRID_WEEKS,
): GridDay[][] {
  const mondayIndex = (today.getDay() + 6) % 7; // getDay() starts on Sunday
  const firstMonday = addDays(today, -mondayIndex - (weeks - 1) * 7);
  const todayKey = toDateKey(today);

  return Array.from({ length: 7 }, (_, row) =>
    Array.from({ length: weeks }, (_, column) => {
      const key = toDateKey(addDays(firstMonday, column * 7 + row));
      const minutes = minutesByDay.get(key) ?? 0;
      const goal = goalOn(key, goals);
      return {
        key,
        minutes,
        status: goal === null ? "unmet" : getDayStatus(minutes, goal),
        // These keys sort the same way as the dates they stand for.
        isFuture: key > todayKey,
      };
    }),
  );
}

// Days in a row that hit the goal. Today only adds to the streak once it's met,
// and not having met it yet doesn't break the streak, since the day isn't over.
export function getCurrentStreak(
  today: Date,
  minutesByDay: Map<string, number>,
  goals: GoalChange[],
): number {
  const metOn = (date: Date) => {
    const key = toDateKey(date);
    const goal = goalOn(key, goals);
    return goal !== null && (minutesByDay.get(key) ?? 0) >= goal;
  };

  let streak = metOn(today) ? 1 : 0;
  let day = addDays(today, -1);
  while (metOn(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export function getLongestStreak(
  today: Date,
  minutesByDay: Map<string, number>,
  goals: GoalChange[],
): number {
  if (goals.length === 0) return 0;

  let firstDayKey = goals[0].starts_on;
  for (const dayKey of minutesByDay.keys()) {
    if (dayKey < firstDayKey) firstDayKey = dayKey;
  }

  const [year, month, dayOfMonth] = firstDayKey.split("-").map(Number);
  let day = new Date(year, month - 1, dayOfMonth);
  const todayKey = toDateKey(today);
  let streak = 0;
  let longestStreak = 0;

  while (toDateKey(day) <= todayKey) {
    const key = toDateKey(day);
    const goal = goalOn(key, goals);

    if (goal !== null && (minutesByDay.get(key) ?? 0) >= goal) {
      streak += 1;
      longestStreak = Math.max(longestStreak, streak);
    } else {
      streak = 0;
    }

    day = addDays(day, 1);
  }

  return longestStreak;
}

export function sumPagesRead(
  sessions: { book_id: string; page_reached: number | null }[],
): number {
  const furthestPageByBook = new Map<string, number>();

  for (const session of sessions) {
    if (session.page_reached === null) continue;

    furthestPageByBook.set(
      session.book_id,
      Math.max(
        furthestPageByBook.get(session.book_id) ?? 0,
        session.page_reached,
      ),
    );
  }

  return [...furthestPageByBook.values()].reduce(
    (total, pages) => total + pages,
    0,
  );
}

export function getGoalMessage(
  minutes: number,
  goal: number,
  streak: number,
): string {
  const remaining = goal - minutes;
  if (remaining <= 0) {
    return `Goal met! You're on a ${streak}-day streak.`;
  }
  const unit = remaining === 1 ? "minute" : "minutes";
  return streak > 0
    ? `${remaining} more ${unit} to keep streak!`
    : `${remaining} more ${unit} to start a streak!`;
}
