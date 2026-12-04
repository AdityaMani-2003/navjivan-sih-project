import React, { useState, useEffect, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  Dimensions,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import Toast from "react-native-toast-message";
import { safeGoBack } from "../utils/navigation";
import {
  Utensils,
  Droplets,
  Plus,
  Minus,
  Sparkles,
  ArrowLeft,
  Flame,
  Trash2,
  Edit3,
  AlertTriangle,
} from "lucide-react-native";
import { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOW } from "../constants/theme";
import Card from "../components/ui/Card";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import ProgressBar from "../components/ui/ProgressBar";
import { useUser } from "../context/UserContext";
import api, { deleteNutritionMeal, updateNutritionMeal } from "../services/api";

const { width } = Dimensions.get("window");

interface IndianMealPreset {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  category: string;
}

const POPULAR_INDIAN_PRESETS: IndianMealPreset[] = [
  { id: "p1", name: "Paneer Bhurji (200g)", calories: 340, protein: 22, carbs: 12, fat: 24, category: "Lunch" },
  { id: "p2", name: "Dal Tadka + 2 Multigrain Roti", calories: 380, protein: 14, carbs: 62, fat: 8, category: "Dinner" },
  { id: "p3", name: "3 Boiled Eggs + Black Pepper", calories: 210, protein: 18, carbs: 2, fat: 15, category: "Breakfast" },
  { id: "p4", name: "Roasted Chana Chaat (100g)", calories: 190, protein: 12, carbs: 28, fat: 4, category: "Snack" },
  { id: "p5", name: "Bihar Sattu Protein Shake (40g)", calories: 260, protein: 20, carbs: 36, fat: 3, category: "Breakfast" },
  { id: "p6", name: "Moong Dal Cheela with Mint Chutney", calories: 240, protein: 15, carbs: 32, fat: 6, category: "Breakfast" },
];

export default function NutritionScreen() {
  const router = useRouter();
  const { addXP } = useUser();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Nutrition totals
  const [totalCalories, setTotalCalories] = useState(0);
  const [totalProtein, setTotalProtein] = useState(0);
  const [totalCarbs, setTotalCarbs] = useState(0);
  const [totalFat, setTotalFat] = useState(0);
  const [waterLitres, setWaterLitres] = useState(1.5);
  const [meals, setMeals] = useState<any[]>([]);

  // AI Meal Analysis & Manual Meal Form state
  const [mealDescription, setMealDescription] = useState("");
  const [analyzingMeal, setAnalyzingMeal] = useState(false);
  const [aiUnavailableMsg, setAiUnavailableMsg] = useState<string | null>(null);
  const [mealModalVisible, setMealModalVisible] = useState(false);
  const [editingMealId, setEditingMealId] = useState<string | null>(null);
  const [formName, setFormName] = useState("");
  const [formCalories, setFormCalories] = useState("");
  const [formProtein, setFormProtein] = useState("");
  const [formCarbs, setFormCarbs] = useState("");
  const [formFat, setFormFat] = useState("");
  const [savingMeal, setSavingMeal] = useState(false);

  const targetCalories = 2200;
  const targetProtein = 130;
  const targetCarbs = 220;
  const targetFat = 65;
  const targetWater = 3.0;

  const fetchTodayNutrition = useCallback(async () => {
    try {
      const res = await api.get("/api/v1/nutrition/today");
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        setTotalCalories(d.totalCalories || 0);
        setTotalProtein(d.totalProtein || 0);
        setTotalCarbs(d.totalCarbs || 0);
        setTotalFat(d.totalFat || 0);
        setWaterLitres(d.waterLitres ?? 1.5);
        setMeals(d.meals || []);
      }
    } catch (err) {
      console.warn("Failed to fetch nutrition:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchTodayNutrition();
  }, [fetchTodayNutrition]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchTodayNutrition();
  };

  const handleAddPreset = async (preset: IndianMealPreset) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (_e) {}

    const newMeal = {
      name: preset.name,
      calories: preset.calories,
      protein: preset.protein,
      carbs: preset.carbs,
      fat: preset.fat,
      time: preset.category.toLowerCase(),
    };

    setTotalCalories((c) => c + preset.calories);
    setTotalProtein((p) => p + preset.protein);
    setTotalCarbs((cb) => cb + preset.carbs);
    setTotalFat((f) => f + preset.fat);
    setMeals((m) => [newMeal, ...m]);
    addXP(20);

    Toast.show({
      type: "success",
      text1: "Meal Logged!",
      text2: `+${preset.calories} kcal | +${preset.protein}g protein (+20 XP)`,
    });

    try {
      await api.post("/api/v1/nutrition/log", newMeal);
    } catch (err) {
      console.warn("Failed to save meal:", err);
    }
  };

  const handleWaterStep = async (delta: number) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (_e) {}

    const newWater = Math.max(0, Math.round((waterLitres + delta) * 100) / 100);
    setWaterLitres(newWater);

    if (delta > 0) {
      addXP(5);
    }

    try {
      await api.post("/api/v1/nutrition/log", { waterLitres: newWater });
    } catch (err) {
      console.warn("Failed to update water:", err);
    }
  };

  const handleAiAnalyze = async () => {
    if (!mealDescription.trim()) return;

    setAnalyzingMeal(true);
    setAiUnavailableMsg(null);
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (_e) {}

    try {
      const res = await api.post("/api/v1/ai/analyze-meal", {
        mealDescription: mealDescription.trim(),
      });

      if (res.data?.success && res.data.analysis) {
        const an = res.data.analysis;
        const newMeal = {
          name: an.dish_name || mealDescription.trim(),
          calories: Number(an.estimated_calories || 0),
          protein: Number(an.protein_g || 0),
          carbs: Number(an.carbs_g || 0),
          fat: Number(an.fats_g || 0),
          time: "lunch",
          isAiEstimate: true,
        };

        const logRes = await api.post("/api/v1/nutrition/log", newMeal);
        if (logRes.data?.success && logRes.data.data) {
          const d = logRes.data.data;
          setTotalCalories(d.totalCalories || 0);
          setTotalProtein(d.totalProtein || 0);
          setTotalCarbs(d.totalCarbs || 0);
          setTotalFat(d.totalFat || 0);
          setMeals(d.meals || []);
        }
        setMealDescription("");
        addXP(10);

        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (_e) {}

        Toast.show({
          type: "success",
          text1: `${newMeal.name} Analyzed (AI Estimate)`,
          text2: `${newMeal.calories} kcal & ${newMeal.protein}g protein logged`,
        });
      }
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 503 || err?.response?.data?.error?.code === "AI_UNAVAILABLE") {
        setAiUnavailableMsg("AI meal analysis is unavailable right now — enter macros manually or pick a preset below.");
        setFormName(mealDescription.trim());
        setMealModalVisible(true);
      } else {
        Toast.show({ type: "error", text1: "Analysis Error", text2: "Could not compute meal macros." });
      }
    } finally {
      setAnalyzingMeal(false);
    }
  };

  const openManualMealModal = (meal?: any) => {
    if (meal) {
      setEditingMealId(meal._id);
      setFormName(meal.name || "");
      setFormCalories(String(meal.calories ?? ""));
      setFormProtein(String(meal.protein ?? ""));
      setFormCarbs(String(meal.carbs ?? ""));
      setFormFat(String(meal.fat ?? ""));
    } else {
      setEditingMealId(null);
      setFormName("");
      setFormCalories("");
      setFormProtein("");
      setFormCarbs("");
      setFormFat("");
    }
    setMealModalVisible(true);
  };

  const handleSaveManualMeal = async () => {
    if (!formName.trim()) {
      Toast.show({ type: "error", text1: "Meal Name Required" });
      return;
    }
    setSavingMeal(true);
    try {
      const payload = {
        name: formName.trim(),
        calories: Math.max(0, Number(formCalories || 0)),
        protein: Math.max(0, Number(formProtein || 0)),
        carbs: Math.max(0, Number(formCarbs || 0)),
        fat: Math.max(0, Number(formFat || 0)),
        time: "lunch",
      };
      const res = editingMealId
        ? await updateNutritionMeal(editingMealId, payload)
        : await api.post("/api/v1/nutrition/log", payload);
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        setTotalCalories(d.totalCalories || 0);
        setTotalProtein(d.totalProtein || 0);
        setTotalCarbs(d.totalCarbs || 0);
        setTotalFat(d.totalFat || 0);
        setMeals(d.meals || []);
      }
      setMealModalVisible(false);
      Toast.show({
        type: "success",
        text1: editingMealId ? "Meal Updated" : "Meal Logged",
      });
    } catch (_err) {
      Toast.show({ type: "error", text1: "Save Failed", text2: "Could not save meal." });
    } finally {
      setSavingMeal(false);
    }
  };

  const handleDeleteMeal = async (mealId: string) => {
    try {
      const res = await deleteNutritionMeal(mealId);
      if (res.data?.success && res.data.data) {
        const d = res.data.data;
        setTotalCalories(d.totalCalories || 0);
        setTotalProtein(d.totalProtein || 0);
        setTotalCarbs(d.totalCarbs || 0);
        setTotalFat(d.totalFat || 0);
        setMeals(d.meals || []);
        Toast.show({ type: "info", text1: "Meal Removed" });
      }
    } catch (_err) {
      Toast.show({ type: "error", text1: "Delete Failed" });
    }
  };

  const proteinGap = Math.max(0, targetProtein - totalProtein);
  const waterGap = Math.max(0, Math.round((targetWater - waterLitres) * 10) / 10);
  const nutrientSuggestion =
    proteinGap > 40
      ? `You need ${proteinGap}g more protein today — try Paneer Bhurji (22g) or Sattu Shake (20g).`
      : waterGap > 0.5
      ? `Drink ${waterGap}L more water to hit your ${targetWater}L hydration goal.`
      : "Great balance! Your protein and hydration targets are on track today.";

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={() => safeGoBack()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={22} color={COLORS.textPrimary} />
        </Pressable>

        <View style={styles.headerTitleBox}>
          <Text style={styles.headerTitle}>Nutrition Fuel</Text>
          <Text style={styles.headerSubtitle}>Desi Macro Tracking & Hydration</Text>
        </View>

        <View style={styles.headerPlaceholder} />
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
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text style={styles.loadingText}>Balancing nutritional profile...</Text>
          </View>
        ) : (
          <>
            {/* Macro Totals Hero Card */}
            <Card style={styles.macroCard} elevation="medium">
              <View style={styles.macroHeader}>
                <View style={styles.calorieInfo}>
                  <Text style={styles.calorieKicker}>TODAY'S ENERGY INTAKE</Text>
                  <Text style={styles.calorieNum}>
                    {totalCalories}{" "}
                    <Text style={styles.calorieTarget}>/ {targetCalories} kcal</Text>
                  </Text>
                </View>
                <Flame size={28} color={COLORS.accent} />
              </View>

              <ProgressBar
                progress={Math.min(1, totalCalories / targetCalories)}
                color={COLORS.primary}
                height={8}
                style={{ marginVertical: SPACING.md }}
              />

              {/* 3 Macro Breakdown Columns */}
              <View style={styles.macrosRow}>
                {/* Protein */}
                <View style={styles.macroCol}>
                  <View style={styles.macroLabelRow}>
                    <View style={[styles.macroDot, { backgroundColor: COLORS.primary }]} />
                    <Text style={styles.macroName}>Protein</Text>
                  </View>
                  <Text style={styles.macroValue}>
                    {totalProtein}g{" "}
                    <Text style={styles.macroSub}>/ {targetProtein}g</Text>
                  </Text>
                  <ProgressBar
                    progress={Math.min(1, totalProtein / targetProtein)}
                    color={COLORS.primary}
                    height={4}
                    style={{ marginTop: 4 }}
                  />
                </View>

                {/* Carbs */}
                <View style={styles.macroCol}>
                  <View style={styles.macroLabelRow}>
                    <View style={[styles.macroDot, { backgroundColor: COLORS.secondary }]} />
                    <Text style={styles.macroName}>Carbs</Text>
                  </View>
                  <Text style={styles.macroValue}>
                    {totalCarbs}g{" "}
                    <Text style={styles.macroSub}>/ {targetCarbs}g</Text>
                  </Text>
                  <ProgressBar
                    progress={Math.min(1, totalCarbs / targetCarbs)}
                    color={COLORS.secondary}
                    height={4}
                    style={{ marginTop: 4 }}
                  />
                </View>

                {/* Fats */}
                <View style={styles.macroCol}>
                  <View style={styles.macroLabelRow}>
                    <View style={[styles.macroDot, { backgroundColor: COLORS.accent }]} />
                    <Text style={styles.macroName}>Fats</Text>
                  </View>
                  <Text style={styles.macroValue}>
                    {totalFat}g <Text style={styles.macroSub}>/ {targetFat}g</Text>
                  </Text>
                  <ProgressBar
                    progress={Math.min(1, totalFat / targetFat)}
                    color={COLORS.accent}
                    height={4}
                    style={{ marginTop: 4 }}
                  />
                </View>
              </View>
            </Card>

            {/* Hydration Tracker Card */}
            <Card style={styles.waterCard} elevation="low">
              <View style={styles.waterTopRow}>
                <View style={styles.waterIconBox}>
                  <Droplets size={22} color={COLORS.info} />
                </View>
                <View style={styles.waterInfo}>
                  <Text style={styles.waterTitle}>Daily Hydration</Text>
                  <Text style={styles.waterSubtitle}>
                    {waterLitres.toFixed(1)}L of {targetWater}L target ({Math.round(waterLitres * 4)} glasses)
                  </Text>
                </View>

                <View style={styles.waterStepper}>
                  <Pressable
                    onPress={() => handleWaterStep(-0.25)}
                    style={styles.stepBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Decrease water"
                  >
                    <Minus size={16} color={COLORS.textPrimary} />
                  </Pressable>

                  <Pressable
                    onPress={() => handleWaterStep(0.25)}
                    style={[styles.stepBtn, { backgroundColor: COLORS.info }]}
                    accessibilityRole="button"
                    accessibilityLabel="Add water glass"
                  >
                    <Plus size={16} color={COLORS.textInverse} />
                  </Pressable>
                </View>
              </View>

              <ProgressBar
                progress={Math.min(1, waterLitres / targetWater)}
                color={COLORS.info}
                height={6}
                style={{ marginTop: SPACING.md }}
              />
            </Card>

            {/* Diet Nutrient Suggestion Banner */}
            <Card accent="secondary" style={styles.waterCard} elevation="low">
              <Text style={{ ...TYPOGRAPHY.label, color: COLORS.secondaryLight, marginBottom: 4 }}>
                DIET NUTRIENTS SUGGESTION
              </Text>
              <Text style={{ ...TYPOGRAPHY.body, fontSize: 14, color: COLORS.textPrimary }}>
                {nutrientSuggestion}
              </Text>
            </Card>

            {/* AI Meal Analyzer Input Card */}
            <Card style={styles.aiCard} elevation="medium">
              <View style={styles.aiHeader}>
                <Sparkles size={20} color={COLORS.primary} />
                <Text style={styles.aiHeading}>AI Indian Meal Scanner</Text>
              </View>
              <Text style={styles.aiDesc}>
                Type any Indian dish (e.g. "2 Aloo Parathas with 1 cup curd") to estimate macros, or add a meal manually.
              </Text>

              {aiUnavailableMsg && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 8,
                    backgroundColor: COLORS.warningDim,
                    padding: 10,
                    borderRadius: RADIUS.md,
                    marginBottom: 12,
                  }}
                >
                  <AlertTriangle size={16} color={COLORS.warning} />
                  <Text style={{ ...TYPOGRAPHY.caption, color: COLORS.warning, flex: 1 }}>
                    {aiUnavailableMsg}
                  </Text>
                </View>
              )}

              <TextInput
                style={styles.aiInput}
                placeholder="Describe your meal in plain English or Hindi..."
                placeholderTextColor={COLORS.textMuted}
                value={mealDescription}
                onChangeText={setMealDescription}
              />

              <View style={{ flexDirection: "row", gap: 10 }}>
                <Button
                  title={analyzingMeal ? "Analyzing..." : "AI Scan Meal"}
                  variant="primary"
                  size="md"
                  onPress={handleAiAnalyze}
                  disabled={analyzingMeal || !mealDescription.trim()}
                  style={{ flex: 1 }}
                />
                <Button
                  title="+ Manual Meal"
                  variant="outline"
                  size="md"
                  onPress={() => openManualMealModal()}
                  style={{ flex: 1 }}
                />
              </View>
            </Card>

            {/* Quick Add Popular Indian Staples */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionHeading}>Quick Add Indian High-Protein Staples</Text>
              <View style={styles.presetsGrid}>
                {POPULAR_INDIAN_PRESETS.map((preset) => (
                  <Pressable
                    key={preset.id}
                    onPress={() => handleAddPreset(preset)}
                    style={styles.presetItem}
                    accessibilityRole="button"
                  >
                    <View style={styles.presetTop}>
                      <Text style={styles.presetName} numberOfLines={1}>
                        {preset.name}
                      </Text>
                      <Plus size={16} color={COLORS.primary} />
                    </View>
                    <Text style={styles.presetMacros}>
                      {preset.calories} kcal • {preset.protein}g protein
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            {/* Today's Logged Meals */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionHeading}>Logged Today ({meals.length})</Text>
              {meals.length === 0 ? (
                <Card style={styles.emptyMealsCard}>
                  <Utensils size={32} color={COLORS.textMuted} />
                  <Text style={styles.emptyMealsTitle}>No Meals Logged Yet</Text>
                  <Text style={styles.emptyMealsDesc}>
                    Tap any preset above or use the AI scanner to log your calories and macros.
                  </Text>
                </Card>
              ) : (
                <View style={styles.mealsList}>
                  {meals.map((meal, idx) => (
                    <Card key={meal._id || idx} style={styles.mealItemCard} elevation="low">
                      <View style={styles.mealItemRow}>
                        <View style={styles.mealIconBox}>
                          <Utensils size={18} color={COLORS.primary} />
                        </View>
                        <View style={styles.mealInfo}>
                          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                            <Text style={styles.mealName}>{meal.name}</Text>
                            {meal.isAiEstimate && (
                              <Badge text="AI estimate" variant="secondary" size="sm" />
                            )}
                          </View>
                          <Text style={styles.mealMacros}>
                            {meal.calories} kcal • {meal.protein}g P • {meal.carbs}g C • {meal.fat}g F
                          </Text>
                        </View>
                        {meal._id && (
                          <View style={{ flexDirection: "row", gap: 6 }}>
                            <Pressable onPress={() => openManualMealModal(meal)} style={{ padding: 6 }}>
                              <Edit3 size={16} color={COLORS.textSecondary} />
                            </Pressable>
                            <Pressable onPress={() => handleDeleteMeal(meal._id)} style={{ padding: 6 }}>
                              <Trash2 size={16} color={COLORS.danger} />
                            </Pressable>
                          </View>
                        )}
                      </View>
                    </Card>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Manual / Edit Meal Modal */}
      <Modal visible={mealModalVisible} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.7)", justifyContent: "center", padding: 20 }}>
          <Card accent="primary" style={{ padding: 20 }}>
            <Text style={{ ...TYPOGRAPHY.h3, color: COLORS.textPrimary, marginBottom: 12 }}>
              {editingMealId ? "Edit Meal" : "Add Meal Manually"}
            </Text>
            <TextInput
              style={styles.aiInput}
              placeholder="Meal name (e.g. Dal Chawal)"
              placeholderTextColor={COLORS.textMuted}
              value={formName}
              onChangeText={setFormName}
            />
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                style={[styles.aiInput, { flex: 1 }]}
                placeholder="Calories"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="numeric"
                value={formCalories}
                onChangeText={setFormCalories}
              />
              <TextInput
                style={[styles.aiInput, { flex: 1 }]}
                placeholder="Protein (g)"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="numeric"
                value={formProtein}
                onChangeText={setFormProtein}
              />
            </View>
            <View style={{ flexDirection: "row", gap: 8 }}>
              <TextInput
                style={[styles.aiInput, { flex: 1 }]}
                placeholder="Carbs (g)"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="numeric"
                value={formCarbs}
                onChangeText={setFormCarbs}
              />
              <TextInput
                style={[styles.aiInput, { flex: 1 }]}
                placeholder="Fat (g)"
                placeholderTextColor={COLORS.textMuted}
                keyboardType="numeric"
                value={formFat}
                onChangeText={setFormFat}
              />
            </View>
            <View style={{ flexDirection: "row", gap: 10 }}>
              <Button title="Cancel" variant="outline" onPress={() => setMealModalVisible(false)} style={{ flex: 1 }} />
              <Button
                title={savingMeal ? "Saving..." : "Save Meal"}
                variant="primary"
                onPress={handleSaveManualMeal}
                disabled={savingMeal}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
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
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  headerTitleBox: {
    alignItems: "center",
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
  headerPlaceholder: {
    width: 44,
  },
  scrollContent: {
    padding: SPACING.lg,
    gap: SPACING.lg,
  },
  loadingBox: {
    paddingVertical: 80,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.md,
  },
  loadingText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  macroCard: {
    padding: SPACING.lg,
  },
  macroHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  calorieInfo: {
    flexDirection: "column",
  },
  calorieKicker: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  calorieNum: {
    ...TYPOGRAPHY.h1,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  calorieTarget: {
    ...TYPOGRAPHY.body,
    color: COLORS.textMuted,
  },
  macrosRow: {
    flexDirection: "row",
    gap: SPACING.md,
    marginTop: SPACING.xs,
  },
  macroCol: {
    flex: 1,
  },
  macroLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  macroDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  macroName: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: "600",
    fontSize: 11,
  },
  macroValue: {
    ...TYPOGRAPHY.body,
    fontWeight: "700",
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  macroSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    fontSize: 10,
  },
  waterCard: {
    padding: SPACING.md,
  },
  waterTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  waterIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: "rgba(59, 130, 246, 0.15)",
    alignItems: "center",
    justifyContent: "center",
  },
  waterInfo: {
    flex: 1,
  },
  waterTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  waterSubtitle: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  waterStepper: {
    flexDirection: "row",
    gap: SPACING.xs,
  },
  stepBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  aiCard: {
    padding: SPACING.lg,
  },
  aiHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginBottom: 4,
  },
  aiHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  aiDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginBottom: SPACING.md,
  },
  aiInput: {
    backgroundColor: COLORS.surfaceElevated,
    color: COLORS.textPrimary,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    fontSize: 14,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    marginBottom: SPACING.md,
  },
  sectionBox: {
    gap: SPACING.sm,
  },
  sectionHeading: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  presetsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.sm,
  },
  presetItem: {
    width: (width - SPACING.lg * 2 - SPACING.sm) / 2,
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  presetTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  presetName: {
    ...TYPOGRAPHY.caption,
    fontWeight: "700",
    color: COLORS.textPrimary,
    flex: 1,
    marginRight: 4,
  },
  presetMacros: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    fontSize: 11,
  },
  emptyMealsCard: {
    padding: SPACING.xl,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.xs,
  },
  emptyMealsTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginTop: SPACING.xs,
  },
  emptyMealsDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    textAlign: "center",
  },
  mealsList: {
    gap: SPACING.xs,
  },
  mealItemCard: {
    padding: SPACING.md,
  },
  mealItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  mealIconBox: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primaryDim,
    alignItems: "center",
    justifyContent: "center",
  },
  mealInfo: {
    flex: 1,
  },
  mealName: {
    ...TYPOGRAPHY.body,
    fontWeight: "600",
    color: COLORS.textPrimary,
  },
  mealMacros: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
    fontSize: 11,
  },
  timeTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surfaceElevated,
  },
  timeTagText: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.textMuted,
    textTransform: "capitalize",
  },
});
