import { StatusBar } from "expo-status-bar";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import { BrandHeader } from "@/components/brand-header";
import { Palette } from "@/constants/palette";
import { Fonts } from "@/constants/theme";
import { supabase } from "@/lib/supabase";

type Mode = "signIn" | "signUp";

export default function AuthForm() {
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [message, setMessage] = useState("");
  const passwordInput = useRef<TextInput>(null);

  const isSignIn = mode === "signIn";

  async function signIn() {
    setErrorMessage("");
    setMessage("");

    if (!email.trim() || !password) {
      setErrorMessage("Enter both your email and password.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) setErrorMessage(error.message);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to log in right now. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function signUp() {
    setErrorMessage("");
    setMessage("");

    if (!email.trim() || !password) {
      setErrorMessage("Enter both your email and password.");
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });

      if (error) {
        setErrorMessage(error.message);
      } else if (!data.session) {
        setMessage("Check your inbox to confirm your new account.");
      } else {
        setMessage("Your account is ready. Welcome to Reademption!");
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create your account right now. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function sendPasswordReset() {
    setErrorMessage("");
    setMessage("");

    if (!email.trim()) {
      setErrorMessage("Enter your email address and we’ll send a reset link.");
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
      if (error) {
        setErrorMessage(error.message);
      } else {
        setMessage(
          "If an account exists for that email, a reset link is on its way.",
        );
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to send a reset link right now. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit() {
    if (isSignIn) {
      void signIn();
    } else {
      void signUp();
    }
  }

  function switchMode() {
    setMode(isSignIn ? "signUp" : "signIn");
    setPassword("");
    setShowPassword(false);
    setErrorMessage("");
    setMessage("");
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <BrandHeader />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.body}
      >
        <ScrollView
          contentContainerStyle={styles.bodyContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {isSignIn ? "Welcome back" : "Start your story"}
              </Text>
              <Text style={styles.cardSubtitle}>
                {isSignIn
                  ? "Sign in to pick up where you left off."
                  : "Create an account and make every page count."}
              </Text>

              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={Palette.muted}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passwordInput.current?.focus()}
                editable={!loading}
                accessibilityLabel="Email"
              />

              <View style={styles.passwordLabelRow}>
                <Text style={styles.label}>Password</Text>
                {isSignIn ? (
                  <Pressable
                    onPress={sendPasswordReset}
                    disabled={loading}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text style={styles.forgotText}>Forgot password?</Text>
                  </Pressable>
                ) : null}
              </View>
              <View style={styles.passwordRow}>
                <TextInput
                  ref={passwordInput}
                  style={[styles.input, styles.passwordInput]}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor={Palette.muted}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete={isSignIn ? "current-password" : "new-password"}
                  textContentType={isSignIn ? "password" : "newPassword"}
                  returnKeyType="go"
                  onSubmitEditing={handleSubmit}
                  editable={!loading}
                  accessibilityLabel="Password"
                />
                <Pressable
                  style={styles.showPassword}
                  onPress={() => setShowPassword(!showPassword)}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword ? "Hide password" : "Show password"
                  }
                  accessibilityState={{ selected: showPassword }}
                  hitSlop={8}
                >
                  <Text style={styles.showPasswordText}>
                    {showPassword ? "Hide" : "Show"}
                  </Text>
                </Pressable>
              </View>

              <Pressable
                style={[styles.submitButton, loading && styles.buttonDisabled]}
                onPress={handleSubmit}
                disabled={loading}
                accessibilityRole="button"
                accessibilityState={{ disabled: loading, busy: loading }}
              >
                {loading ? (
                  <ActivityIndicator color={Palette.text} />
                ) : (
                  <Text style={styles.submitText}>
                    {isSignIn ? "Log in" : "Create account"}
                  </Text>
                )}
              </Pressable>

              {errorMessage ? (
                <Text
                  style={styles.error}
                  accessibilityRole="alert"
                  accessibilityLiveRegion="polite"
                >
                  {errorMessage}
                </Text>
              ) : null}
              {message ? (
                <Text style={styles.message} accessibilityLiveRegion="polite">
                  {message}
                </Text>
              ) : null}
            </View>

            <Pressable
              onPress={switchMode}
              style={styles.switchLink}
              disabled={loading}
              accessibilityRole="button"
            >
              <Text style={styles.switchText}>
                {isSignIn ? "New around here? " : "Already have an account? "}
                <Text style={styles.switchAction}>
                  {isSignIn ? "Create an account" : "Log in"}
                </Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Palette.page,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
  },
  content: {
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  card: {
    backgroundColor: Palette.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Palette.divider,
    padding: 22,
  },
  cardTitle: {
    color: Palette.text,
    fontFamily: Fonts.serif,
    fontSize: 25,
    fontWeight: "700",
    textAlign: "center",
  },
  cardSubtitle: {
    color: Palette.muted,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 12,
  },
  label: {
    color: Palette.text,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 8,
  },
  input: {
    minHeight: 50,
    backgroundColor: Palette.tile,
    color: Palette.text,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Palette.divider,
  },
  passwordLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 1,
  },
  forgotText: {
    color: Palette.red,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 12,
    marginBottom: 8,
  },
  passwordRow: {
    justifyContent: "center",
  },
  passwordInput: {
    paddingRight: 68,
  },
  showPassword: {
    position: "absolute",
    right: 4,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  showPasswordText: {
    color: Palette.muted,
    fontSize: 13,
    fontWeight: "700",
  },
  submitButton: {
    backgroundColor: Palette.red,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    borderRadius: 12,
    marginTop: 22,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  submitText: {
    color: Palette.text,
    fontSize: 16,
    fontWeight: "700",
  },
  error: {
    color: Palette.error,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 12,
    textAlign: "center",
  },
  message: {
    color: Palette.text,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 12,
    textAlign: "center",
  },
  switchLink: {
    alignSelf: "center",
    padding: 14,
    marginTop: 2,
  },
  switchText: {
    color: Palette.muted,
    fontSize: 13,
  },
  switchAction: {
    color: Palette.text,
    fontWeight: "700",
  },
});
