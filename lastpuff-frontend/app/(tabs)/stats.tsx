import React, { useEffect, useState, useCallback } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
  RefreshControl,
  Pressable,
  Dimensions,
  ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Rect, Line, Text as SvgText } from "react-native-svg";
import * as Haptics from "expo-haptics";
import {
  IndianRupee,
  ShieldCheck,
  HeartPulse,
  Flame,
  Footprints,
  Award,
  Zap,
  Activity,
  TrendingUp,
  Clock,
  Sparkles,
} from "lucide-react-native";
import { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOW } from "../../constants/theme";
import Card from "../../components/ui/Card";
import EmptyState from "../../components/ui/EmptyState";
import StatCard from "../../components/ui/StatCard";
import ProgressRing from "../../components/ui/ProgressRing";
import { useUser } from "../../context/UserContext";
import api, { fetchMoodHistory, fetchNutritionSummary } from "../../services/api";

const { width } = Dimensions.get("window");
const CHART_WIDTH = width - SPACING.lg * 2 - SPACING.lg * 2;
const CHART_HEIGHT = 160;

const RANGES = [
  { id: "7d", label: "7 Days" },
  { id: "30d", label: "30 Days" },
  { id: "90d", label: "90 Days" },
];

export default function StatsScreen() {
  const { userType, profile } = useUser();
  const isSmoker = userType !== "non-smoker";

  const [selectedRange, setSelectedRange] = useState("7d");
  const [stats, setStats] = useState<any>(null);
  const [rangeData, setRangeData] = useState<any[]>([]);
  const [moodLogs, setMoodLogs] = useState<any[]>([]);
  const [nutritionSummary, setNutritionSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchData = useCallback(async (range = selectedRange) => {
    try {
      const [statsRes, rangeRes, moodRes, nutriRes] = await Promise.all([
        api.get("/api/v1/progress/stats"),
        api.get(`/api/v1/progress?range=${range}`),
        fetchMoodHistory().catch(() => null),
        fetchNutritionSummary(range).catch(() => null),
      ]);

      if (statsRes.data?.success) {
        setStats(statsRes.data.data || statsRes.data);
      }
      if (rangeRes.data?.success && Array.isArray(rangeRes.data.data)) {
        setRangeData(rangeRes.data.data);
      }
      if (moodRes?.data?.success && Array.isArray(moodRes.data.data)) {
        setMoodLogs(moodRes.data.data.filter((m: any) => typeof m.mood === "number"));
      }
      if (nutriRes?.data?.success && nutriRes.data?.data) {
        setNutritionSummary(nutriRes.data.data);
      }
    } catch (err) {
      console.warn("Failed to fetch stats:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedRange]);

  useEffect(() => {
    fetchData(selectedRange);
  }, [selectedRange, fetchData]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchData();
  };

  const handleRangeChange = (rangeId: string) => {
    try {
      Haptics.selectionAsync();
    } catch (_e) {}
    setSelectedRange(rangeId);
  };

  // Real chart series from server logs only (never synthesize fake history)
  const chartDays = rangeData.slice(-7).map((item) => {
    const d = new Date(item.date);
    const label = isNaN(d.getTime())
      ? "Day"
      : d.toLocaleDateString("en-US", { weekday: "short" });
    return {
      day: label,
      cravings: item.cravingsLogged || 0,
      resisted: item.cravingsResisted || 0,
      steps: item.stepsCount || 0,
    };
  });

  const hasChartData = chartDays.length >= 2;
  const maxVal = hasChartData
    ? Math.max(
        1,
        ...chartDays.map((d) =>
          isSmoker ? Math.max(d.cravings, d.resisted, 1) : Math.max(d.steps, 1000)
        )
      )
    : 1;

  const daysSmokeFree = stats?.daysSmokeFree ?? 0;
  const checkInCount = rangeData.filter((d) => (d.xpEarned || 0) > 0 || (d.tasksCompleted || 0) > 0).length;
  const rangeTargetDays = selectedRange === "90d" ? 90 : selectedRange === "30d" ? 30 : 7;
  const consistencyPct = Math.min(100, Math.round((checkInCount / rangeTargetDays) * 100));

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Analytics & Progress</Text>
          <Text style={styles.headerSubtitle}>
            {isSmoker ? "Clinical Cessation Metrics" : "Biometrics & Physical Conditioning"}
          </Text>
        </View>

        <View style={styles.rangeSelector}>
          {RANGES.map((r) => (
            <Pressable
              key={r.id}
              onPress={() => handleRangeChange(r.id)}
              style={[
                styles.rangeChip,
                selectedRange === r.id && styles.rangeChipActive,
              ]}
              accessibilityRole="button"
            >
              <Text
                style={[
                  styles.rangeChipText,
                  selectedRange === r.id && styles.rangeChipTextActive,
                ]}
              >
                {r.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.primary}
          />
        }
      >
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Compiling biometric models...</Text>
          </View>
        ) : (
          <>
            {/* Top Stat Cards Grid */}
            <View style={styles.statsGrid}>
              {isSmoker ? (
                <>
                  <StatCard
                    title="Money Saved"
                    value={`₹${(stats?.moneySaved ?? 0).toLocaleString()}`}
                    icon={<IndianRupee size={20} color={COLORS.primary} />}
                    variant="primary"
                    style={{ flex: 1 }}
                  />
                  <StatCard
                    title="Cigs Avoided"
                    value={String(stats?.cigsAvoided ?? 0)}
                    icon={<ShieldCheck size={20} color={COLORS.secondary} />}
                    variant="secondary"
                    style={{ flex: 1 }}
                  />
                </>
              ) : (
                <>
                  <StatCard
                    title="Steps Tracked"
                    value={(stats?.totalStepsThisWeek ?? 0).toLocaleString()}
                    icon={<Footprints size={20} color={COLORS.secondary} />}
                    variant="secondary"
                    style={{ flex: 1 }}
                  />
                  <StatCard
                    title="Active Streak"
                    value={`${stats?.streak ?? 0} days`}
                    icon={<Flame size={20} color={COLORS.accent} />}
                    variant="accent"
                    style={{ flex: 1 }}
                  />
                </>
              )}
            </View>

            <View style={styles.statsGrid}>
              {isSmoker ? (
                <>
                  <StatCard
                    title="Life Regained"
                    value={`${stats?.hoursLifeGained ?? 0}h`}
                    subtitle="11m per cigarette"
                    icon={<HeartPulse size={20} color={COLORS.error} />}
                    variant="default"
                    style={{ flex: 1 }}
                  />
                  <StatCard
                    title="Active Streak"
                    value={`${stats?.streak ?? 0} days`}
                    icon={<Flame size={20} color={COLORS.accent} />}
                    variant="accent"
                    style={{ flex: 1 }}
                  />
                </>
              ) : (
                <>
                  <StatCard
                    title="Total XP"
                    value={(stats?.xp ?? 0).toLocaleString()}
                    icon={<Award size={20} color={COLORS.secondary} />}
                    variant="secondary"
                    style={{ flex: 1 }}
                  />
                  <StatCard
                    title="Consistency"
                    value={`${consistencyPct}%`}
                    icon={<Zap size={20} color={COLORS.primary} />}
                    variant="default"
                    style={{ flex: 1 }}
                  />
                </>
              )}
            </View>

            {/* SVG Interactive Chart Card */}
            <Card style={styles.chartCard} elevation="medium">
              <View style={styles.chartHeader}>
                <View>
                  <Text style={styles.chartTitle}>
                    {isSmoker ? "Cravings Resisted vs Logged" : "Daily Step Consistency"}
                  </Text>
                  <Text style={styles.chartSubtitle}>
                    {isSmoker
                      ? `${selectedRange.toUpperCase()} Impulse Management`
                      : "Daily Step Target: 8,000 steps"}
                  </Text>
                </View>

                {isSmoker && hasChartData && (
                  <View style={styles.legendRow}>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: COLORS.primary }]} />
                      <Text style={styles.legendText}>Resisted</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: COLORS.secondary }]} />
                      <Text style={styles.legendText}>Total</Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Chart SVG or Honest Empty State */}
              {!hasChartData ? (
                <EmptyState
                  icon={<TrendingUp size={32} color={COLORS.textMuted} />}
                  title="Not enough history yet"
                  description="Log at least 2 days of check-ins, cravings, or Padyatra steps to see your progress chart."
                />
              ) : (
              <View style={styles.chartSvgContainer}>
                <Svg width={CHART_WIDTH} height={CHART_HEIGHT}>
                  {/* Grid baseline */}
                  <Line
                    x1="0"
                    y1={CHART_HEIGHT - 25}
                    x2={CHART_WIDTH}
                    y2={CHART_HEIGHT - 25}
                    stroke={COLORS.surfaceBorder}
                    strokeWidth="1"
                  />

                  {chartDays.map((item, idx) => {
                    const barWidth = CHART_WIDTH / chartDays.length;
                    const x = idx * barWidth + barWidth * 0.2;
                    const usableHeight = CHART_HEIGHT - 40;

                    if (isSmoker) {
                      const totalH = Math.max(4, (item.cravings / maxVal) * usableHeight);
                      const resH = Math.max(4, (item.resisted / maxVal) * usableHeight);
                      const yTotal = CHART_HEIGHT - 25 - totalH;
                      const yRes = CHART_HEIGHT - 25 - resH;

                      return (
                        <React.Fragment key={`${item.day}-${idx}`}>
                          <Rect
                            x={x}
                            y={yTotal}
                            width={barWidth * 0.3}
                            height={totalH}
                            rx={3}
                            fill={COLORS.secondaryDim}
                          />
                          <Rect
                            x={x + barWidth * 0.35}
                            y={yRes}
                            width={barWidth * 0.3}
                            height={resH}
                            rx={3}
                            fill={COLORS.primary}
                          />
                          <SvgText
                            x={x + barWidth * 0.3}
                            y={CHART_HEIGHT - 8}
                            fill={COLORS.textMuted}
                            fontSize="11"
                            textAnchor="middle"
                          >
                            {item.day}
                          </SvgText>
                        </React.Fragment>
                      );
                    } else {
                      const stepH = Math.max(4, (item.steps / maxVal) * usableHeight);
                      const y = CHART_HEIGHT - 25 - stepH;
                      const isMet = item.steps >= 8000;

                      return (
                        <React.Fragment key={`${item.day}-${idx}`}>
                          <Rect
                            x={x}
                            y={y}
                            width={barWidth * 0.55}
                            height={stepH}
                            rx={4}
                            fill={isMet ? COLORS.primary : COLORS.secondary}
                          />
                          <SvgText
                            x={x + barWidth * 0.28}
                            y={CHART_HEIGHT - 8}
                            fill={COLORS.textMuted}
                            fontSize="11"
                            textAnchor="middle"
                          >
                            {item.day}
                          </SvgText>
                        </React.Fragment>
                      );
                    }
                  })}
                </Svg>
              </View>
              )}
            </Card>

            {/* Nutrition & Mood Summary */}
            {nutritionSummary?.averages && (
              <Card style={styles.milestonesCard} elevation="low">
                <View style={styles.milestoneHeader}>
                  <Activity size={20} color={COLORS.secondary} />
                  <Text style={styles.milestoneHeading}>Nutrition Averages ({selectedRange.toUpperCase()})</Text>
                </View>
                <View style={styles.statsGrid}>
                  <StatCard
                    title="Avg Calories"
                    value={`${nutritionSummary.averages.calories || 0} kcal`}
                    variant="default"
                    style={{ flex: 1 }}
                  />
                  <StatCard
                    title="Avg Protein"
                    value={`${nutritionSummary.averages.protein || 0}g`}
                    variant="default"
                    style={{ flex: 1 }}
                  />
                </View>
              </Card>
            )}

            {moodLogs.length > 0 && (
              <Card style={styles.milestonesCard} elevation="low">
                <View style={styles.milestoneHeader}>
                  <Sparkles size={20} color={COLORS.primary} />
                  <Text style={styles.milestoneHeading}>7-Day Mood Strip</Text>
                </View>
                <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                  {moodLogs.map((m, i) => (
                    <View
                      key={i}
                      style={{
                        backgroundColor: COLORS.surfaceElevated,
                        paddingHorizontal: 10,
                        paddingVertical: 6,
                        borderRadius: RADIUS.md,
                        borderWidth: 1,
                        borderColor: COLORS.surfaceBorder,
                      }}
                    >
                      <Text style={{ color: COLORS.textPrimary, fontSize: 12, fontWeight: "700" }}>
                        {new Date(m.date).toLocaleDateString("en-US", { weekday: "short" })}: {m.mood}/5
                      </Text>
                    </View>
                  ))}
                </View>
              </Card>
            )}

            {/* Dynamic Health Restoration Milestones (based on real daysSmokeFree) */}
            <Card style={styles.milestonesCard} elevation="medium">
              <View style={styles.milestoneHeader}>
                <HeartPulse size={20} color={COLORS.primary} />
                <Text style={styles.milestoneHeading}>
                  {isSmoker ? "Organ Recovery Timeline" : "Metabolic Conditioning"}
                </Text>
              </View>

              {[
                {
                  name: "24h Carbon Monoxide Purge",
                  desc: "Bloodstream carbon monoxide drops to normal physiological levels.",
                  targetDays: 1,
                  color: COLORS.primary,
                },
                {
                  name: "48h Nerve Ending Regeneration",
                  desc: "Olfactory and gustatory receptors regrowing; taste and smell sharpen.",
                  targetDays: 2,
                  color: COLORS.secondary,
                },
                {
                  name: "1-Month Cilia Clearance",
                  desc: "Bronchial cilia recovering to clear mucus and reduce infection risk.",
                  targetDays: 30,
                  color: COLORS.accent,
                },
              ].map((m, idx) => {
                const prog = Math.min(1, daysSmokeFree / m.targetDays);
                const pct = Math.round(prog * 100);
                return (
                  <React.Fragment key={m.name}>
                    {idx > 0 && <View style={styles.milestoneDivider} />}
                    <View style={styles.milestoneRow}>
                      <ProgressRing
                        progress={prog}
                        size={64}
                        strokeWidth={6}
                        color={m.color}
                        backgroundColor={COLORS.surfaceBorder}
                      />
                      <View style={styles.milestoneInfo}>
                        <Text style={styles.milestoneName}>{m.name}</Text>
                        <Text style={styles.milestoneDesc}>{m.desc}</Text>
                        <Text style={[styles.milestoneStatus, { color: m.color }]}>
                          {pct >= 100 ? "100% COMPLETED" : `${pct}% PROGRESS (${daysSmokeFree}/${m.targetDays}d)`}
                        </Text>
                      </View>
                    </View>
                  </React.Fragment>
                );
              })}
            </Card>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    backgroundColor: COLORS.surface,
  },
  headerTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  rangeSelector: {
    flexDirection: "row",
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.md,
    padding: 3,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  rangeChip: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  rangeChipActive: {
    backgroundColor: COLORS.primary,
  },
  rangeChipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: "600",
  },
  rangeChipTextActive: {
    color: COLORS.textInverse,
  },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  loadingContainer: {
    paddingVertical: 80,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.md,
  },
  loadingText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  statsGrid: {
    flexDirection: "row",
    gap: SPACING.md,
  },
  chartCard: {
    padding: SPACING.lg,
  },
  chartHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: SPACING.md,
  },
  chartTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  chartSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    fontSize: 10,
  },
  chartSvgContainer: {
    alignItems: "center",
    justifyContent: "center",
    marginTop: SPACING.xs,
  },
  milestonesCard: {
    padding: SPACING.lg,
  },
  milestoneHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  milestoneHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  milestoneRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  milestoneInfo: {
    flex: 1,
  },
  milestoneName: {
    ...TYPOGRAPHY.bodyLarge,
    fontWeight: "700",
    color: COLORS.textPrimary,
  },
  milestoneDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  milestoneStatus: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primary,
    fontWeight: "700",
    fontSize: 10,
    marginTop: 4,
    letterSpacing: 0.5,
  },
  milestoneDivider: {
    height: 1,
    backgroundColor: COLORS.surfaceBorder,
    marginVertical: SPACING.md,
  },
});