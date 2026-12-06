import {
  fetchUserStatistics,
  logReadingSession,
  type CurrentRead,
} from "@/api";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({
  supabase: {
    auth: { getUser: jest.fn() },
    from: jest.fn(),
  },
}));

const mockGetUser = supabase.auth.getUser as jest.Mock;
const mockFrom = supabase.from as jest.Mock;

const book: CurrentRead = {
  book_id: "book-1",
  title: "A Test Book",
  author: "Test Author",
  cover_url: null,
  page_count: 300,
  current_page: 10,
  status: "reading",
};

describe("logReadingSession system flow", () => {
  const userBooks = {
    update: jest.fn(),
    eq: jest.fn(),
    select: jest.fn(),
  };
  const sessions = { insert: jest.fn() };

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 10, 15, 12));
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: "reader-1" } }, error: null });
    userBooks.update.mockReturnValue(userBooks);
    userBooks.eq.mockReturnValue(userBooks);
    userBooks.select.mockResolvedValue({ data: [{ book_id: "book-1" }], error: null });
    sessions.insert.mockResolvedValue({ error: null });
    mockFrom.mockImplementation((table: string) =>
      table === "user_books" ? userBooks : sessions,
    );
  });

  afterEach(() => jest.useRealTimers());

  test("updates progress then records a dated reading session", async () => {
    await logReadingSession({ book, minutes: 25, page: 42 });

    expect(userBooks.update).toHaveBeenCalledWith({
      current_page: 42,
      status: "reading",
    });
    expect(sessions.insert).toHaveBeenCalledWith({
      user_id: "reader-1",
      book_id: "book-1",
      minutes: 25,
      page_reached: 42,
      read_on: "2026-11-15",
    });
  });

  test("marks a book finished when the submitted page reaches its total", async () => {
    await logReadingSession({ book, minutes: 15, page: 300 });

    expect(userBooks.update).toHaveBeenCalledWith({
      current_page: 300,
      status: "finished",
    });
    expect(sessions.insert).toHaveBeenCalledTimes(1);
  });

  test("computes profile statistics from the signed-in user's activity", async () => {
    jest.setSystemTime(new Date(2026, 0, 5, 12));
    mockGetUser.mockResolvedValue({
      data: {
        user: {
          id: "reader-1",
          email: "reader@example.com",
          user_metadata: { display_name: "Reader" },
        },
      },
      error: null,
    });

    const results = {
      user_books: {
        data: [
          { status: "finished" },
          { status: "reading" },
          { status: "want_to_read" },
        ],
        error: null,
      },
      reading_sessions: {
        data: [
          {
            book_id: "book-1",
            minutes: 20,
            read_on: "2026-01-03",
            page_reached: 20,
          },
          {
            book_id: "book-1",
            minutes: 15,
            read_on: "2026-01-04",
            page_reached: 42,
          },
          {
            book_id: "book-2",
            minutes: 30,
            read_on: "2026-01-04",
            page_reached: 10,
          },
        ],
        error: null,
      },
      reading_goals: {
        data: [{ starts_on: "2026-01-03", minutes: 20 }],
        error: null,
      },
    };

    mockFrom.mockImplementation((table: keyof typeof results) => {
      const result = results[table];
      const query = {
        select: jest.fn(),
        eq: jest.fn(),
        order: jest.fn(),
      };

      query.select.mockReturnValue(query);
      query.eq.mockImplementation(() =>
        table === "reading_goals" ? query : Promise.resolve(result),
      );
      query.order.mockResolvedValue(result);

      return query;
    });

    await expect(fetchUserStatistics()).resolves.toEqual({
      username: "Reader",
      current_streak: 2,
      highest_streak: 2,
      pages_read: 52,
      minutes_read: 65,
      books_in_library: 3,
      books_read: 1,
    });
    expect(mockFrom).toHaveBeenCalledWith("user_books");
    expect(mockFrom).toHaveBeenCalledWith("reading_sessions");
    expect(mockFrom).toHaveBeenCalledWith("reading_goals");
  });
});
