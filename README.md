## Access Control

Reademption uses Supabase Auth for account creation, sign-in, session management, and JWT-based authentication. The React Native app stores the signed-in session in AsyncStorage. Supabase Row Level Security protects user-specific library data.

### Sign-Up Flow

```mermaid
sequenceDiagram
    participant User
    participant App as React Native App
    participant Auth as Supabase Auth
    participant DB as Supabase Database
    participant Store as AsyncStorage

    User->>App: Enter email and password
    App->>Auth: signUp(email, password)
    Auth->>DB: Create protected auth user
    DB-->>Auth: User created
    Auth-->>App: Session and JWT
    App->>Store: Save session
    App-->>User: Open authenticated app
```

### Sign-In Flow

```mermaid
sequenceDiagram
    participant User
    participant App as React Native App
    participant Auth as Supabase Auth
    participant DB as Supabase Database
    participant Store as AsyncStorage

    User->>App: Enter email and password
    App->>Auth: signInWithPassword(email, password)
    Auth->>DB: Verify stored credentials
    DB-->>Auth: Credentials valid
    Auth-->>App: Session and JWT
    App->>Store: Save session
    App-->>User: Open authenticated app
```

### Protected Personal-Library Request

```mermaid
sequenceDiagram
    participant App as React Native App
    participant Store as AsyncStorage
    participant SB as Supabase API
    participant RLS as RLS Policy
    participant DB as Supabase Database

    App->>Store: Read saved session/JWT
    Store-->>App: Session
    App->>SB: Request user_books with session
    SB->>RLS: Check auth.uid() equals user_id

    alt User owns row
        RLS->>DB: Allow query
        DB-->>SB: User's library rows
        SB-->>App: Personal library data
    else User does not own row
        RLS-->>SB: Deny access
        SB-->>App: No unauthorized data returned
    end
```

### Implementation Notes

- Supabase Auth manages account creation, password security, session creation, and JWT issuance.
- AsyncStorage persists the user session on the mobile device.
- Shared book metadata is stored in `books`.
- User-specific reading data is stored in `user_books`.
- RLS policies use `auth.uid() = user_id` so users can access only their own library records.

## Daily Goal Reminders

On iOS and Android, readers can opt in to local reminders from the dashboard after setting a daily goal. They can choose a start and end hour (6 AM–10 PM) and a reminder interval (1, 2, 3, 4, or 6 hours); the default is 9 AM–9 PM every 3 hours. Reminders are scheduled ahead within the platform's pending-notification limit, and the rest of today's reminders are skipped when the goal is met. Notification permission is requested only when the reader turns reminders on. After adding `expo-notifications`, rebuild the native development app to include the notification module.

## Continuous Integration

The GitHub Actions workflow in `.github/workflows/ci-testing.yml` runs linting, type-checking, and tests, then generates and compiles Android and iOS debug apps. The iOS build compiles Expo modules from source because the precompiled `ExpoModulesCore` framework is not resolved by the simulator build. Native project folders are generated from Expo config during CI and are not committed.

## Mobile Releases

The Azure Static Web Apps steps in the course handout do not apply to this native mobile app. Mobile builds and store submissions need a chosen distribution target and Expo/EAS plus any required Apple or Google developer credentials; no web deployment is configured.
