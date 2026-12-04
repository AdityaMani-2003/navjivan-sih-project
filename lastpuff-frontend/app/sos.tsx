import React, { useContext, useEffect, useState } from "react";
import {
  Dimensions,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Linking from "expo-linking";
import * as Haptics from "expo-haptics";
import ConfettiCannon from "react-native-confetti-cannon";
import Toast from "react-native-toast-message";
import { safeGoBack } from "../utils/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Gamepad2,
  Phone,
  ShieldCheck,
  UserPlus,
  Wind,
} from "lucide-react-native";

import API, { logCraving } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useUser } from "../context/UserContext";
import { enqueueAction } from "../services/offlineQueue";
import { COLORS, RADIUS, SHADOW, SPACING, TYPOGRAPHY } from "../constants/theme";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Chip from "../components/ui/Chip";

const { width } = Dimensions.get("window");

const TRIGGERS = ["Stress", "After Meals", "Chai / Coffee", "Social", "Boredom"];
const INTENSITIES = [2, 4, 6, 8, 10];

export default function SOSScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { addXP } = useUser();

  const [secondsLeft, setSecondsLeft] = useState(180);
  const [timerRunning, setTimerRunning] = useState(true);
  const [showConfetti, setShowConfetti] = useState(false);
  const [loggedOutcome, setLoggedOutcome] = useState<boolean | null>(null);
  const [selectedTrigger, setSelectedTrigger] = useState("Stress");
  const [selectedIntensity, setSelectedIntensity] = useState(6);
  const [xpAwarded, setXpAwarded] = useState(50);

  useEffect(() => {
    let interval: any = null;
    if (timerRunning && secondsLeft > 0) {
      interval = setInterval(() => {
        setSecondsLeft((prev) => prev - 1);
      }, 1000);
    } else if (secondsLeft === 0) {
      setTimerRunning(false);
    }
    return () => clearInterval(interval);
  }, [timerRunning, secondsLeft]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const handleOutcome = async (resisted: boolean) => {
    if (loggedOutcome !== null) return;
    setLoggedOutcome(resisted);
    if (resisted) {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (_e) {}
      setShowConfetti(true);
    } else {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch (_e) {}
    }

    try {
      const res = await logCraving(selectedIntensity, selectedTrigger.toLowerCase(), undefined, resisted, "sos_room");
      const serverXp = res.data?.data?.xpAwarded ?? (resisted ? 50 : 10);
      setXpAwarded(serverXp);
      addXP(serverXp);
      Toast.show({
        type: resisted ? "success" : "info",
        text1: resisted ? "Craving Conquered!" : "Craving Logged",
        text2: `+${serverXp} XP added to your recovery bank.`,
      });
    } catch (_err) {
      await enqueueAction("LOG_CRAVING", {
        triggerType: selectedTrigger.toLowerCase(),
        intensity: selectedIntensity,
        resisted,
        interventionUsed: "sos_room",
      });
      Toast.show({
        type: "info",
        text1: "Saved offline",
        text2: "Your craving log will sync automatically when online.",
      });
    }
  };

  const supportPhone = user?.emergencyContact?.phone?.trim() || "1800112356";
  const supportTitle = user?.emergencyContact?.name
    ? `Call ${user.emergencyContact.name}`
    : "Call National Quitline";
  const supportDesc = user?.emergencyContact?.phone
    ? `${user.emergencyContact.phone} • Personal support contact`
    : "1800-11-2356 (Toll Free, Confidential Support)";

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <Pressable onPress={() => safeGoBack()} style={styles.backBtn}>
            <ArrowLeft size={24} color={COLORS.textPrimary} />
          </Pressable>
          <Text style={styles.topBarTitle}>Emergency Craving Shield</Text>
          <View style={styles.backBtnPlaceholder} />
        </View>

        {/* Hero Countdown Section */}
        <View style={styles.timerSection}>
          <Text style={styles.sosKicker}>🆘 SOS</Text>
          <Text style={styles.timerDisplay}>{formatTimer(secondsLeft)}</Text>
          <Text style={styles.timerSubtitle}>
            Take a deep breath. An average craving peaks and passes in 3–5 minutes.
          </Text>
        </View>

        {/* 3 Intervention Cards */}
        <View style={styles.interventionsSection}>
          <Text style={styles.sectionTitle}>Choose Your Intervention</Text>

          {/* Card 1: Breathe */}
          <Pressable
            onPress={() => router.push("/games/breathing" as any)}
            style={styles.interventionCard}
            accessibilityRole="button"
          >
            <View style={[styles.cardIconBox, { backgroundColor: COLORS.infoDim }]}>
              <Wind size={24} color={COLORS.info} />
            </View>
            <View style={styles.cardTextBox}>
              <Text style={styles.cardTitle}>Breathe 4-7-8</Text>
              <Text style={styles.cardDesc}>
                Calm the autonomic nervous system and release muscle tension
              </Text>
            </View>
          </Pressable>

          {/* Card 2: Play */}
          <Pressable
            onPress={() => router.push("/games/bubble-burst" as any)}
            style={styles.interventionCard}
            accessibilityRole="button"
          >
            <View style={[styles.cardIconBox, { backgroundColor: COLORS.secondaryDim }]}>
              <Gamepad2 size={24} color={COLORS.secondary} />
            </View>
            <View style={styles.cardTextBox}>
              <Text style={styles.cardTitle}>Distract Yourself</Text>
              <Text style={styles.cardDesc}>
                Play a 60-second kinetic game to hijack the craving loop
              </Text>
            </View>
          </Pressable>

          {/* Card 3: Talk */}
          <Pressable
            onPress={() => Linking.openURL(`tel:${supportPhone}`)}
            style={styles.interventionCard}
            accessibilityRole="button"
          >
            <View style={[styles.cardIconBox, { backgroundColor: COLORS.successDim }]}>
              <Phone size={24} color={COLORS.success} />
            </View>
            <View style={styles.cardTextBox}>
              <Text style={styles.cardTitle}>{supportTitle}</Text>
              <Text style={styles.cardDesc}>{supportDesc}</Text>
            </View>
          </Pressable>
        </View>

        {/* Trigger & Intensity + Outcome Feedback Section */}
        <Card style={styles.outcomeCard}>
          <Text style={styles.outcomeTitle}>Log Craving & Outcome</Text>

          {loggedOutcome === null ? (
            <>
              <Text style={{ ...TYPOGRAPHY.label, color: COLORS.textSecondary, marginBottom: 8 }}>
                TRIGGER
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                {TRIGGERS.map((t) => (
                  <Chip
                    key={t}
                    label={t}
                    selected={selectedTrigger === t}
                    onPress={() => setSelectedTrigger(t)}
                  />
                ))}
              </View>
              <Text style={{ ...TYPOGRAPHY.label, color: COLORS.textSecondary, marginBottom: 8 }}>
                INTENSITY (1–10)
              </Text>
              <View style={{ flexDirection: "row", gap: 8, marginBottom: 16 }}>
                {INTENSITIES.map((val) => (
                  <Chip
                    key={val}
                    label={String(val)}
                    selected={selectedIntensity === val}
                    onPress={() => setSelectedIntensity(val)}
                  />
                ))}
              </View>
              <View style={styles.outcomeButtonsRow}>
                <Button
                  title="Yes, I Resisted!"
                  onPress={() => handleOutcome(true)}
                  variant="primary"
                  size="md"
                  style={styles.outcomeBtn}
                />
                <Button
                  title="I Slipped"
                  onPress={() => handleOutcome(false)}
                  variant="ghost"
                  size="md"
                  style={styles.outcomeBtn}
                />
              </View>
            </>
          ) : loggedOutcome ? (
            <View style={styles.outcomeSuccessBox}>
              <ShieldCheck size={28} color={COLORS.success} style={{ marginBottom: 6 }} />
              <Text style={styles.outcomeSuccessTitle}>+{xpAwarded} XP Earned!</Text>
              <Text style={styles.outcomeSuccessDesc}>
                Every resistance rewires your brain's dopamine reward pathways.
              </Text>
              <Button
                title="Back to Home"
                onPress={() => safeGoBack("/(tabs)")}
                variant="outline"
                size="sm"
                style={{ marginTop: 12 }}
              />
            </View>
          ) : (
            <View style={styles.outcomeSlipBox}>
              <Text style={styles.outcomeSlipTitle}>That's completely okay.</Text>
              <Text style={styles.outcomeSlipDesc}>
                Recovery is not all-or-nothing. Note your trigger, drink cold water, and keep going.
              </Text>
              <Button
                title="Back to Home"
                onPress={() => safeGoBack("/(tabs)")}
                variant="outline"
                size="sm"
                style={{ marginTop: 12 }}
              />
            </View>
          )}
        </Card>
      </ScrollView>

      {showConfetti && (
        <ConfettiCannon
          count={70}
          origin={{ x: width / 2, y: 0 }}
          fallSpeed={3000}
          fadeOut
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  topBarTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  backBtnPlaceholder: {
    width: 44,
  },
  timerSection: {
    alignItems: "center",
    marginBottom: 32,
  },
  sosKicker: {
    ...TYPOGRAPHY.h1,
    color: COLORS.danger,
    marginBottom: 6,
  },
  timerDisplay: {
    fontSize: 56,
    fontWeight: "800",
    color: COLORS.textPrimary,
    lineHeight: 64,
  },
  timerSubtitle: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginTop: 8,
    maxWidth: 280,
    lineHeight: 22,
  },
  interventionsSection: {
    gap: 14,
    marginBottom: 28,
  },
  sectionTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: 6,
  },
  interventionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    minHeight: 84,
    ...SHADOW.sm,
  },
  cardIconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  cardTextBox: {
    flex: 1,
  },
  cardTitle: {
    ...TYPOGRAPHY.h3,
    fontSize: 16,
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  cardDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  outcomeCard: {
    padding: 20,
    alignItems: "center",
  },
  outcomeTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: 16,
    textAlign: "center",
  },
  outcomeButtonsRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  outcomeBtn: {
    flex: 1,
  },
  outcomeSuccessBox: {
    alignItems: "center",
    paddingVertical: 8,
  },
  outcomeSuccessTitle: {
    ...TYPOGRAPHY.h2,
    color: COLORS.success,
    marginBottom: 4,
  },
  outcomeSuccessDesc: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },
  outcomeSlipBox: {
    alignItems: "center",
    paddingVertical: 8,
  },
  outcomeSlipTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.warning,
    marginBottom: 4,
  },
  outcomeSlipDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },
});
