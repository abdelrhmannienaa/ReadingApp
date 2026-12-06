import {
  daysAgoKey,
  getCurrentStreak,
  getLongestStreak,
  type GoalChange,
  sumMinutesByDay,
  sumPagesRead,
  toDateKey,
} from "@/lib/reading-stats";
import { supabase } from "@/lib/supabase";
import { Platform } from "react-native";

export type SearchBook = {
  open_library_id: string;
  title: string;
  author: string;
  page_count: number | null;
  cover_url: string | null;
};

export type BookDetails = {
  open_library_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  page_count: number | null;
  description: string;
};

export type LibraryBook = {
  user_book_id: string;
  status: string;
  current_page: number;
  book: {
    id: string;
    title: string;
    author: string;
    page_count: number | null;
    cover_url: string | null;
    open_library_id: string;
  };
};
export type ReadingStatus = "want_to_read" | "reading" | "finished";
export type UserStatistics = {
  username: string | null;
  current_streak: number;
  highest_streak: number;
  pages_read: number;
  minutes_read: number;
  books_in_library: number;
  books_read: number;
};

const API_BASE_URL =
  Platform.OS === "web"
    ? ""
    : Platform.OS === "android"
      ? "http://10.0.2.2:3001"
      : "http://localhost:3001";

export async function searchBooks(query: string): Promise<SearchBook[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/books/search?q=${encodeURIComponent(query)}`,
  );

  if (!response.ok) {
    throw new Error("Failed to search books");
  }

  return response.json();
}
export async function fetchDiscoverBooks(
  subject: string,
  offset: number,
): Promise<SearchBook[]> {
  const response = await fetch(
    `${API_BASE_URL}/api/books/discover?subject=${encodeURIComponent(subject)}&offset=${offset}`,
  );

  if (!response.ok) {
    throw new Error(`Failed to fetch ${subject} discovery books`);
  }

  return response.json();
}

export async function fetchBookDetails(workId: string): Promise<BookDetails> {
  const response = await fetch(
    `${API_BASE_URL}/api/books/details/${encodeURIComponent(workId)}`,
  );

  if (!response.ok) {
    throw new Error("Failed to fetch book details");
  }

  return response.json();
}

export async function addBookToLibrary(book: BookDetails): Promise<void> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("You must be signed in to add a book.");
  }

  const { data: existingBook, error: findBookError } = await supabase
    .from("books")
    .select("id")
    .eq("open_library_id", book.open_library_id)
    .maybeSingle();

  if (findBookError) {
    throw new Error(findBookError.message);
  }

  let bookId = existingBook?.id;

  if (!bookId) {
    const { data: newBook, error: insertBookError } = await supabase
      .from("books")
      .insert({
        open_library_id: book.open_library_id,
        title: book.title,
        author: book.author,
        cover_url: book.cover_url,
        page_count: book.page_count,
      })
      .select("id")
      .single();

    if (insertBookError) {
      throw new Error(insertBookError.message);
    }

    if (!newBook) {
      throw new Error("Could not create the book.");
    }

    bookId = newBook.id;
  }

  const { error: userBookError } = await supabase.from("user_books").insert({
    user_id: user.id,
    book_id: bookId,
    status: "want_to_read",
    current_page: 0,
  });

  if (userBookError) {
    throw new Error(userBookError.message);
  }
}

// Checks whether the currently signed-in user already saved this book.
export type MyLibraryEntry = {
  user_book_id: string;
  status: ReadingStatus;
};

export async function fetchMyLibraryEntry(
  openLibraryId: string,
): Promise<MyLibraryEntry | null> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("You must be signed in.");
  }

  // Find the shared book first.
  const { data: book, error: bookError } = await supabase
    .from("books")
    .select("id")
    .eq("open_library_id", openLibraryId)
    .maybeSingle();

  if (bookError) {
    throw new Error(bookError.message);
  }

  // If no shared book exists, it cannot be in this user's library.
  if (!book) {
    return null;
  }

  // Find this user's personal row for that book.
  const { data: userBook, error: userBookError } = await supabase
    .from("user_books")
    .select("id, status")
    .eq("user_id", user.id)
    .eq("book_id", book.id)
    .maybeSingle();

  if (userBookError) {
    throw new Error(userBookError.message);
  }

  if (!userBook) {
    return null;
  }

  return {
    user_book_id: userBook.id,
    status: userBook.status as ReadingStatus,
  };
}

export async function fetchMyLibrary(): Promise<LibraryBook[]> {
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new Error("You must be signed in to view your library.");
  }

  const { data, error } = await supabase
    .from("user_books")
    .select(
      `
      id,
      status,
      current_page,
      books (
        id,
        title,
        author,
        page_count,
        cover_url,
        open_library_id
      )
    `,
    )
    .eq("user_id", user.id);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? [])
    .map((row) => {
      const relatedBook = Array.isArray(row.books) ? row.books[0] : row.books;

      if (!relatedBook) {
        return null;
      }

      return {
        user_book_id: row.id,
        status: row.status,
        current_page: row.current_page,
        book: relatedBook as LibraryBook["book"],
      };
    })
    .filter((libraryBook): libraryBook is LibraryBook => libraryBook !== null);
}
export async function updateBookStatus(
  userBookId: string,
  status: ReadingStatus,
): Promise<void> {
  const { data, error } = await supabase
    .from("user_books")
    .update({ status })
    .eq("id", userBookId)
    .select("id");

  if (error) {
    throw new Error(error.message);
  }

  // RLS can block an update by returning zero changed rows.
  if (!data?.length) {
    throw new Error("Could not update this book's status.");
  }
}

export async function removeBookFromLibrary(userBookId: string): Promise<void> {
  const { data, error } = await supabase
    .from("user_books")
    .delete()
    .eq("id", userBookId)
    .select("id");

  if (error) {
    throw new Error(error.message);
  }

  // RLS can block deletion by returning zero deleted rows.
  if (!data?.length) {
    throw new Error("Could not remove this book from your library.");
  }
}
const SESSION_HISTORY_DAYS = 366;

export type CurrentRead = {
  book_id: string;
  title: string;
  author: string;
  cover_url: string | null;
  page_count: number | null;
  current_page: number;
  status: string;
};

export type ReadingSession = {
  book_id: string;
  minutes: number;
  read_on: string;
  created_at: string;
};

export type DashboardData = {
  displayName: string;
  books: CurrentRead[];
  sessions: ReadingSession[];
  goals: GoalChange[];
};

type UserBookRow = {
  book_id: string;
  status: string;
  current_page: number | null;
  books: {
    title: string;
    author: string;
    cover_url: string | null;
    page_count: number | null;
  };
};

async function getSignedInUser() {
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) {
    throw new Error("You must be signed in.");
  }

  return user;
}

export async function fetchUserStatistics(): Promise<UserStatistics> {
  const user = await getSignedInUser();

  const [libraryResult, sessionsResult, goalsResult] = await Promise.all([
    supabase
      .from("user_books")
      .select("status")
      .eq("user_id", user.id),
    supabase
      .from("reading_sessions")
      .select("book_id, minutes, read_on, page_reached")
      .eq("user_id", user.id),
    supabase
      .from("reading_goals")
      .select("starts_on, minutes")
      .eq("user_id", user.id)
      .order("starts_on", { ascending: true }),
  ]);

  if (libraryResult.error) {
    throw new Error(libraryResult.error.message);
  }
  if (sessionsResult.error) {
    throw new Error(sessionsResult.error.message);
  }
  if (goalsResult.error) {
    throw new Error(goalsResult.error.message);
  }

  const library = libraryResult.data ?? [];
  const sessions = sessionsResult.data ?? [];
  const goals = (goalsResult.data ?? []) as GoalChange[];
  const minutesByDay = sumMinutesByDay(sessions);
  const displayName = user.user_metadata?.display_name;

  return {
    username:
      (typeof displayName === "string" && displayName.trim()) ||
      user.email?.split("@")[0] ||
      null,
    current_streak: getCurrentStreak(new Date(), minutesByDay, goals),
    highest_streak: getLongestStreak(new Date(), minutesByDay, goals),
    pages_read: sumPagesRead(sessions),
    minutes_read: sessions.reduce((total, session) => total + session.minutes, 0),
    books_in_library: library.length,
    books_read: library.filter((book) => book.status === "finished").length,
  };
}

export async function fetchDashboard(): Promise<DashboardData> {
  const user = await getSignedInUser();

  const { data: userBooks, error: userBooksError } = await supabase
    .from("user_books")
    .select(
      "book_id, status, current_page, books(title, author, cover_url, page_count)",
    )
    .eq("user_id", user.id)
    .in("status", ["reading", "want_to_read"]);

  if (userBooksError) {
    throw new Error(userBooksError.message);
  }

  const { data: sessions, error: sessionsError } = await supabase
    .from("reading_sessions")
    .select("book_id, minutes, read_on, created_at")
    .eq("user_id", user.id)
    .gte("read_on", daysAgoKey(new Date(), SESSION_HISTORY_DAYS))
    .order("created_at", { ascending: false });

  if (sessionsError) {
    throw new Error(sessionsError.message);
  }

  const { data: goals, error: goalsError } = await supabase
    .from("reading_goals")
    .select("starts_on, minutes")
    .eq("user_id", user.id)
    .order("starts_on", { ascending: true });

  if (goalsError) {
    throw new Error(goalsError.message);
  }

  // Sessions are newest first, so the first one seen for a book is its latest.
  const lastReadAt = new Map<string, string>();

  for (const session of sessions) {
    if (!lastReadAt.has(session.book_id)) {
      lastReadAt.set(session.book_id, session.created_at);
    }
  }

  const rows = (userBooks ?? []) as unknown as UserBookRow[];

  const books = rows.map((row) => ({
    book_id: row.book_id,
    status: row.status,
    current_page: row.current_page ?? 0,
    ...row.books,
  }));

  books.sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === "reading" ? -1 : 1;
    }

    const aLast = lastReadAt.get(a.book_id) ?? "";
    const bLast = lastReadAt.get(b.book_id) ?? "";

    return bLast.localeCompare(aLast);
  });

  return {
    displayName:
      user.user_metadata?.display_name ?? user.email?.split("@")[0] ?? "reader",
    books,
    sessions,
    goals,
  };
}

export async function logReadingSession(input: {
  book: CurrentRead;
  minutes: number;
  page: number;
}): Promise<void> {
  const { book, minutes, page } = input;
  const user = await getSignedInUser();

  const isFinished = book.page_count !== null && page >= book.page_count;

  const { data: updatedBooks, error: updateError } = await supabase
    .from("user_books")
    .update({
      current_page: page,
      status: isFinished ? "finished" : "reading",
    })
    .eq("user_id", user.id)
    .eq("book_id", book.book_id)
    .select("book_id");

  if (updateError) {
    throw new Error(updateError.message);
  }

  if (!updatedBooks?.length) {
    throw new Error("Could not update your progress on this book.");
  }

  const { error: insertError } = await supabase
    .from("reading_sessions")
    .insert({
      user_id: user.id,
      book_id: book.book_id,
      minutes,
      page_reached: page,
      read_on: toDateKey(new Date()),
    });

  if (insertError) {
    throw new Error(insertError.message);
  }
}

// sets the goal from today onward. Past days keep the goal they had.
export async function setDailyGoal(minutes: number): Promise<void> {
  const user = await getSignedInUser();

  const { error } = await supabase
    .from("reading_goals")
    .upsert(
      { user_id: user.id, starts_on: toDateKey(new Date()), minutes },
      { onConflict: "user_id,starts_on" },
    );

  if (error) {
    throw new Error(error.message);
  }
}
