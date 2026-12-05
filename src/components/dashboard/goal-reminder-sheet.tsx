import { useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  formatReminderHour,
  type GoalReminderSchedule,
} from "@/lib/goal-reminders";

import { Palette } from "./palette";

const HOUR_OPTIONS = Array.from({ length: 17 }, (_, index) => index + 6);
const INTERVAL_OPTIONS = [1, 2, 3, 4, 6];

type GoalReminderSheetProps = {
  schedule: GoalReminderSchedule;
  saving: boolean;
  error: string;
  onClose: () => void;
  onSave: (schedule: GoalReminderSchedule) => void;
};

export function GoalReminderSheet({
  schedule,
  saving,
  error,
  onClose,
  onSave,
}: GoalReminderSheetProps) {
  const [draft, setDraft] = useState(schedule);
  const startOptions = HOUR_OPTIONS.filter(
    (hour) => hour < draft.endHour,
  );
  const endOptions = HOUR_OPTIONS.filter((hour) => hour > draft.startHour);

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close reminder settings"
        />

        <View style={styles.sheet}>
          <Text style={styles.title}>Reminder schedule</Text>
          <Text style={styles.subtitle}>
            Choose the hours and how often you&apos;d like a reading nudge.
          </Text>

          <Text style={styles.label}>Start time</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.timeOptions}
          >
            {startOptions.map((hour) => (
              <TimeOption
                key={hour}
                hour={hour}
                selected={draft.startHour === hour}
                onPress={() => setDraft({ ...draft, startHour: hour })}
              />
            ))}
          </ScrollView>

          <Text style={styles.label}>End time</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.timeOptions}
          >
            {endOptions.map((hour) => (
              <TimeOption
                key={hour}
                hour={hour}
                selected={draft.endHour === hour}
                onPress={() => setDraft({ ...draft, endHour: hour })}
              />
            ))}
          </ScrollView>

          <Text style={styles.label}>Remind me every</Text>
          <View style={styles.intervalOptions}>
            {INTERVAL_OPTIONS.map((hours) => {
              const selected = draft.intervalHours === hours;
              return (
                <Pressable
                  key={hours}
                  style={[
                    styles.intervalOption,
                    selected && styles.optionSelected,
                  ]}
                  onPress={() => setDraft({ ...draft, intervalHours: hours })}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.optionText,
                      selected && styles.optionTextSelected,
                    ]}
                  >
                    {hours} hr{hours === 1 ? "" : "s"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Pressable
            style={[styles.saveButton, saving && styles.saveButtonDisabled]}
            onPress={() => onSave(draft)}
            disabled={saving}
            accessibilityRole="button"
          >
            <Text style={styles.saveText}>
              {saving ? "Saving..." : "Save schedule"}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

function TimeOption({
  hour,
  selected,
  onPress,
}: {
  hour: number;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.timeOption, selected && styles.optionSelected]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={formatReminderHour(hour)}
    >
      <Text
        style={[styles.optionText, selected && styles.optionTextSelected]}
      >
        {formatReminderHour(hour)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  sheet: {
    backgroundColor: Palette.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    paddingBottom: 36,
  },
  title: { color: Palette.text, fontSize: 22, fontWeight: "700" },
  subtitle: {
    color: Palette.muted,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  label: {
    color: Palette.text,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 16,
    marginBottom: 8,
  },
  timeOptions: {
    gap: 8,
    paddingRight: 20,
  },
  timeOption: {
    minWidth: 68,
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: Palette.tile,
  },
  intervalOptions: {
    flexDirection: "row",
    gap: 8,
  },
  intervalOption: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Palette.tile,
  },
  optionSelected: {
    backgroundColor: Palette.red,
  },
  optionText: {
    color: Palette.text,
    fontSize: 13,
    fontWeight: "600",
  },
  optionTextSelected: {
    color: Palette.text,
  },
  error: {
    color: Palette.error,
    fontSize: 14,
    marginTop: 12,
  },
  saveButton: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
    backgroundColor: Palette.red,
    borderRadius: 12,
    marginTop: 20,
  },
  saveButtonDisabled: { opacity: 0.6 },
  saveText: { color: Palette.text, fontSize: 16, fontWeight: "700" },
});
