import {
  getCurrentStreak,
  getLongestStreak,
  goalOn,
  sumMinutesByDay,
  sumPagesRead,
  type GoalChange,
} from "@/lib/reading-stats";

describe("profile reading statistics", () => {
  const goals: GoalChange[] = [
    { starts_on: "2026-01-03", minutes: 20 },
    { starts_on: "2026-01-05", minutes: 30 },
  ];

  const sessions = [
    { read_on: "2026-01-01", minutes: 20 },
    { read_on: "2026-01-02", minutes: 20 },
    { read_on: "2026-01-03", minutes: 20 },
    { read_on: "2026-01-04", minutes: 20 },
    { read_on: "2026-01-05", minutes: 20 },
    { read_on: "2026-01-06", minutes: 30 },
    { read_on: "2026-01-07", minutes: 30 },
  ];

  test("uses the first goal until the user sets a custom goal", () => {
    expect(goalOn("2026-01-02", goals)).toBe(20);
    expect(goalOn("2026-01-05", goals)).toBe(30);
  });

  test("calculates current and longest streak from logged sessions and goals", () => {
    const minutesByDay = sumMinutesByDay(sessions);
    const today = new Date(2026, 0, 7, 12);

    expect(getCurrentStreak(today, minutesByDay, goals)).toBe(2);
    expect(getLongestStreak(today, minutesByDay, goals)).toBe(4);
    expect(getLongestStreak(today, minutesByDay, [])).toBe(0);
  });

  test("counts the furthest recorded page per book, not every session snapshot", () => {
    expect(
      sumPagesRead([
        { book_id: "book-1", page_reached: 20 },
        { book_id: "book-1", page_reached: 45 },
        { book_id: "book-2", page_reached: 100 },
        { book_id: "book-2", page_reached: null },
      ]),
    ).toBe(145);
  });
});
