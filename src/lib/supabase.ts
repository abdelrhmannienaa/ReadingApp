// Gives React Native the URL features that Supabase expects.
import "react-native-url-polyfill/auto";

import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";

// Read the public connection values from the mobile app's .env file.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Stop early with a clear message if the .env values are missing.
if (!supabaseUrl || !supabaseKey) {
  throw new Error("Missing Supabase environment variables.");
}

const authStorage =
  Platform.OS === "web" && typeof window === "undefined"
    ? undefined
    : AsyncStorage;

// Create one reusable Supabase connection for the entire mobile app.
export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    // AsyncStorage's web adapter needs window; Supabase uses memory storage
    // for the server render and AsyncStorage persists sessions on clients.
    storage: authStorage,

    // Keep a user signed in when they reopen the app.
    persistSession: true,

    // Refresh an expiring login token automatically.
    autoRefreshToken: true,

    // This setting is for mobile apps rather than browser URL logins.
    detectSessionInUrl: false,
  },
});
