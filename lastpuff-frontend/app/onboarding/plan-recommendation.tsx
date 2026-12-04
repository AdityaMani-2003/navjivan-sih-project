import React, { useCallback, useContext, useEffect, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import {
  Award,
  Bot,
  Check,
  CheckCircle2,
  Dumbbell,
  Flame,
  Snowflake,
  Sparkles,
  TrendingDown,
  Zap,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Toast from "react-native-toast-message";
import API, { runGoalsAgent, updatePlanApi } from "../../services/api";
import { AuthContext } from "../../context/AuthContext";
import { UserContext } from "../../context/UserContext";
import { COLORS, RADIUS, TYPOGRAPHY } from "../../constants/theme";
import Button from "../../components/ui/Button";
import Card from "../../components/ui/Card";

const SMOKER_PLAN_OPTIONS = [
  {
    type: "cold_turkey",
    title: "Cold Turkey",
    planName: "Navjivan Cold Turkey Freedom Protocol",
    desc: "Stop tobacco completely on Day 1 for maximum neurological reset.",
    icon: Snowflake,
  },
  {
    type: "gradual_reduction",
    title: "Gradual Reduction",
    planName: "Navjivan Gradual Reduction Journey",
    desc: "Step down daily cigarettes systematically over 30 days with craving shields.",
    icon: TrendingDown,
  },
];

const FITNESS_PLAN_OPTIONS = [
  {
    type: "basic",
    title: "Basic",
    planName: "Navjivan Foundational Wellness Path",
    desc: "Low-impact mobility, hydration habits, and steady walking volume.",
    icon: Sparkles,
  },
  {
    type: "intermediate",
    title: "Intermediate",
    planName: "Navjivan Core Fitness Progression",
    desc: "Functional resistance training, core stability, and interval stamina.",
    icon: Dumbbell,
  },
  {
    type: "advanced",
    title: "Advance",
    planName: "Navjivan Athletic Conditioning",
    desc: "High VO2 max conditioning, sport drills, and peak endurance targets.",
    icon: Flame,
  },
];

export default function PlanRecommendationScreen() {
  const router = useRouter();
  const auth = useContext(AuthContext);
  const userCtx = useContext(UserContext);

  const [loading, setLoading] = useState(true);
  const [planData, setPlanData] = useState<any>(null);
  const [recommendedType, setRecommendedType] = useState<string | null>(null);
  const [planError, setPlanError] = useState("");
  const [startError, setStartError] = useState("");
  const [switchingPlan, setSwitchingPlan] = useState(false);
  const [starting, setStarting] = useState(false);
  const [agentGoals, setAgentGoals] = useState<any[]>([]);
  const [synthesizingGoals, setSynthesizingGoals] = useState(false);

  const isSmoker = auth.userType !== "non-smoker";

  const loadPlan = useCallback(async (generate = false) => {
    try {
      setLoading(true);
      setPlanError("");
      if (generate) await API.post("/api/v1/recommendation/generate");
      const res = await API.get("/api/v1/plans/current");
      if (!res.data?.success || !res.data?.data) {
        throw new Error("No recommendation is available yet.");
      }
      setPlanData(res.data.data);
      setRecommendedType((prev) => prev || res.data.data.planType);
    } catch (err) {
      console.error("Fetch plan error:", err);
      setPlanData(null);
      setPlanError("Your personalized plan could not be loaded. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlan();
  }, [loadPlan]);

  // For Non-Smoker flow: GenAI Plan -> Agentic AI -> Task/Goals
  useEffect(() => {
    if (!planData || isSmoker || agentGoals.length > 0) return;
    let cancelled = false;
    (async () => {
      try {
        setSynthesizingGoals(true);
        const res = await runGoalsAgent({ planType: planData.planType, userType: "non-smoker" });
        const goals = res.data?.data?.goals || res.data?.goals || [];
        if (!cancelled && Array.isArray(goals)) {
          setAgentGoals(goals);
        }
      } catch (_err) {
        // Plan tasks/goals remain visible even if optional AI enrichment fails
      } finally {
        if (!cancelled) setSynthesizingGoals(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [planData, isSmoker, agentGoals.length]);

  const planType = planData?.planType || (isSmoker ? "cold_turkey" : "basic");
  const planOptions = isSmoker ? SMOKER_PLAN_OPTIONS : FITNESS_PLAN_OPTIONS;

  const handleSelectPlan = async (newType: string, newName: string) => {
    if (newType === planType || switchingPlan) return;
    try {
      setSwitchingPlan(true);
      try {
        Haptics.selectionAsync();
      } catch {}

      if (planData?._id) {
        const res = await updatePlanApi(planData._id, {
          planType: newType,
          planName: newName,
        });
        if (res.data?.success && res.data?.data) {
          setPlanData(res.data.data);
        } else {
          setPlanData((prev: any) => ({ ...prev, planType: newType, planName: newName }));
        }
      }
      Toast.show({
        type: "success",
        text1: "Plan Selected",
        text2: `Updated to ${newName}`,
      });
    } catch (err) {
      console.warn("Could not update plan:", err);
      Toast.show({
        type: "error",
        text1: "Plan Update Failed",
        text2: "Please check your connection and try again.",
      });
    } finally {
      setSwitchingPlan(false);
    }
  };

  const handleStartJourney = async () => {
    try {
      setStarting(true);
      setStartError("");
      const res = await API.put("/api/v1/auth/profile", { onboardingComplete: true });
      const updatedUser = res.data?.data || res.data?.user;
      if (!res.data?.success || !updatedUser) {
        throw new Error("The server did not confirm onboarding completion.");
      }
      await auth.updateUser(updatedUser);
      await AsyncStorage.setItem("onboarding_complete", "true");
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {}
      await userCtx.refreshProfile();
      router.replace("/(tabs)" as any);
    } catch (err) {
      console.warn("Failed to persist onboarding complete:", err);
      setStartError("We couldn't save your setup. Please try again.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {loading || !planData ? (
        <View style={{ flex: 1, justifyContent: "center", padding: 28 }}>
          <Text style={[styles.title, { textAlign: "center", marginBottom: 12 }]}>
            {loading ? "Preparing your plan" : "Plan not ready yet"}
          </Text>
          <Text style={[styles.explanationText, { textAlign: "center", marginBottom: 24 }]}>
            {loading ? "Loading the recommendation created from your answers…" : planError}
          </Text>
          {!loading && (
            <Button
              title="Generate my plan"
              onPress={() => void loadPlan(true)}
              variant="primary"
              size="lg"
            />
          )}
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Top Header */}
          <View style={styles.header}>
            <Text style={[styles.kicker, { color: isSmoker ? COLORS.primary : COLORS.secondary }]}>
              {isSmoker ? "STEP 6 • SELECT YOUR QUIT PLAN" : "GENAI & CLINICAL PLAN SUGGESTION"}
            </Text>
            <Text style={styles.title}>
              {planData?.planName || "Personalized Health Plan"}
            </Text>
          </View>

          {/* Hero Explanation Card */}
          <Card accent={isSmoker ? "primary" : "secondary"} style={styles.heroCard}>
            <View style={styles.planBadgeRow}>
              <View
                style={[
                  styles.iconBox,
                  { backgroundColor: isSmoker ? COLORS.primaryDim : COLORS.secondaryDim },
                ]}
              >
                {planType === "cold_turkey" ? (
                  <Snowflake size={24} color={COLORS.primary} />
                ) : planType === "gradual_reduction" ? (
                  <TrendingDown size={24} color={COLORS.primary} />
                ) : (
                  <Award size={24} color={COLORS.secondary} />
                )}
              </View>
              <View style={styles.badgeTextContainer}>
                <Text style={styles.badgeLabel}>
                  {isSmoker ? "RECOMMENDED PROTOCOL" : "SUGGESTED FITNESS TIER"}
                </Text>
                <Text style={styles.badgePlanName}>
                  {planType === "cold_turkey"
                    ? "Cold Turkey"
                    : planType === "gradual_reduction"
                    ? "Gradual Reduction"
                    : planType === "advanced"
                    ? "Advance"
                    : planType.charAt(0).toUpperCase() + planType.slice(1)}
                </Text>
              </View>
            </View>

            <Text style={styles.explanationText}>
              {planData?.recommendationExplanation ||
                "Structured according to your assessment markers and readiness levels."}
            </Text>
          </Card>

          {/* Direct Plan Selection (Matches Diagram: Cold Turkey / Gradual Reduction OR Basic / Intermediate / Advance) */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>
              {isSmoker ? "Choose Your Plan" : "Select Training Tier"}
            </Text>
            <View style={styles.planOptionsList}>
              {planOptions.map((opt) => {
                const isSelected = planType === opt.type;
                const isRecommended = recommendedType === opt.type;
                const IconComp = opt.icon;
                const accentColor = isSmoker ? COLORS.primary : COLORS.secondary;
                const accentDim = isSmoker ? COLORS.primaryDim : COLORS.secondaryDim;

                return (
                  <Pressable
                    key={opt.type}
                    onPress={() => handleSelectPlan(opt.type, opt.planName)}
                    disabled={switchingPlan}
                    style={[
                      styles.planOptionCard,
                      isSelected && {
                        borderColor: accentColor,
                        backgroundColor: accentDim,
                      },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                  >
                    <View style={styles.planOptionHeader}>
                      <View style={[styles.planOptionIcon, { backgroundColor: COLORS.surfaceRaised }]}>
                        <IconComp size={20} color={isSelected ? accentColor : COLORS.textSecondary} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.planTitleRow}>
                          <Text style={styles.planOptionTitle}>{opt.title}</Text>
                          {isRecommended && (
                            <View style={[styles.recBadge, { backgroundColor: accentDim, borderColor: accentColor }]}>
                              <Text style={[styles.recBadgeText, { color: accentColor }]}>Recommended</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.planOptionDesc}>{opt.desc}</Text>
                      </View>
                      {isSelected && <CheckCircle2 size={22} color={accentColor} />}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Agentic AI Task & Goals Preview */}
          <View style={styles.section}>
            <View style={styles.agentHeaderRow}>
              <Bot size={18} color={isSmoker ? COLORS.primary : COLORS.secondary} />
              <Text style={styles.sectionHeaderNoMargin}>
                {isSmoker ? "Week 1 Focus & Daily Tasks" : "Agentic AI • Task & Goals"}
              </Text>
            </View>
            <Card style={styles.weekCard}>
              <Text style={styles.weekThemeTitle}>
                Theme: {planData?.weeklyStructure?.[0]?.theme || "Foundation"}
              </Text>
              <Text style={styles.weekFocusSubtitle}>
                {planData?.weeklyStructure?.[0]?.focus || "Building immediate daily consistency"}
              </Text>

              <View style={styles.taskList}>
                {(planData?.weeklyStructure?.[0]?.tasks || []).map((t: any, idx: number) => (
                  <View key={idx} style={styles.taskItem}>
                    <View
                      style={[
                        styles.checkCircle,
                        { backgroundColor: isSmoker ? COLORS.primaryDim : COLORS.secondaryDim },
                      ]}
                    >
                      <Check size={14} color={isSmoker ? COLORS.primary : COLORS.secondary} />
                    </View>
                    <Text style={styles.taskTitle}>{t.title}</Text>
                  </View>
                ))}
              </View>

              {!isSmoker && (
                <View style={styles.agentGoalsBox}>
                  <Text style={styles.agentGoalsLabel}>
                    {synthesizingGoals ? "SYNTHESIZING AGENTIC AI GOALS..." : "AGENTIC AI GOALS QUEUED"}
                  </Text>
                  {agentGoals.slice(0, 3).map((g: any, idx: number) => (
                    <Text key={g._id || idx} style={styles.agentGoalItem}>
                      • {g.title}
                    </Text>
                  ))}
                </View>
              )}
            </Card>
          </View>

          {/* Key Milestones */}
          <View style={styles.section}>
            <Text style={styles.sectionHeader}>First Milestones</Text>
            <View style={styles.milestonesRow}>
              {(planData?.goals || []).slice(0, 2).map((g: any, idx: number) => (
                <View key={idx} style={styles.milestoneBox}>
                  <Zap size={20} color={COLORS.gold} style={styles.milestoneIcon} />
                  <Text style={styles.milestoneTitle}>{g.title}</Text>
                  <Text style={styles.milestoneDeadline}>Target: Day {g.deadline}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Primary CTA (Step 7 -> Home) */}
          <View style={styles.ctaContainer}>
            <Button
              title={starting ? "Launching Home..." : "Start My Plan"}
              onPress={handleStartJourney}
              variant={isSmoker ? "primary" : "secondary"}
              size="lg"
              loading={starting}
              disabled={starting || switchingPlan}
            />
            {!!startError && <Text style={styles.errorText}>{startError}</Text>}
          </View>
        </ScrollView>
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
    paddingTop: 16,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 20,
  },
  kicker: {
    ...TYPOGRAPHY.label,
    letterSpacing: 1,
    marginBottom: 4,
  },
  title: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
  },
  heroCard: {
    marginBottom: 24,
  },
  planBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  badgeTextContainer: {
    flex: 1,
  },
  badgeLabel: {
    ...TYPOGRAPHY.label,
    color: COLORS.textSecondary,
  },
  badgePlanName: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  explanationText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    lineHeight: 22,
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginBottom: 12,
  },
  sectionHeaderNoMargin: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  agentHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  planOptionsList: {
    gap: 10,
  },
  planOptionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  planOptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  planOptionIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: "center",
    justifyContent: "center",
  },
  planTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 2,
  },
  planOptionTitle: {
    ...TYPOGRAPHY.bodyMedium,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  recBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  recBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  planOptionDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  weekCard: {
    padding: 16,
  },
  weekThemeTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    fontSize: 16,
    marginBottom: 4,
  },
  weekFocusSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginBottom: 16,
  },
  taskList: {
    gap: 10,
  },
  taskItem: {
    flexDirection: "row",
    alignItems: "center",
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  taskTitle: {
    ...TYPOGRAPHY.body,
    fontSize: 14,
    color: COLORS.textPrimary,
    flex: 1,
  },
  agentGoalsBox: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 4,
  },
  agentGoalsLabel: {
    ...TYPOGRAPHY.label,
    fontSize: 11,
    color: COLORS.secondaryLight,
    marginBottom: 4,
  },
  agentGoalItem: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
  },
  milestonesRow: {
    flexDirection: "row",
    gap: 12,
  },
  milestoneBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  milestoneIcon: {
    marginBottom: 8,
  },
  milestoneTitle: {
    ...TYPOGRAPHY.label,
    color: COLORS.textPrimary,
    fontWeight: "700",
    marginBottom: 4,
  },
  milestoneDeadline: {
    ...TYPOGRAPHY.caption,
    color: COLORS.gold,
  },
  ctaContainer: {
    marginTop: 8,
    alignItems: "center",
    width: "100%",
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.danger,
    marginTop: 10,
    textAlign: "center",
  },
});
