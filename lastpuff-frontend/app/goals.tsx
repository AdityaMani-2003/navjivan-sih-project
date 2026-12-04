import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import ConfettiCannon from 'react-native-confetti-cannon';
import { safeGoBack } from '../utils/navigation';
import { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOWS } from '../constants/theme';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import {
  createGoalApi,
  fetchMyGoals,
  updateGoalApi,
  deleteGoalApi,
  runGoalsAgent,
  earnXPAction,
} from '../services/api';
import { useUser } from '../context/UserContext';

interface GoalItem {
  _id: string;
  title: string;
  description?: string;
  category: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  isCompleted: boolean;
  aiSuggested?: boolean;
}

export default function GoalsScreen() {
  const router = useRouter();
  const { userType, addXP } = useUser();

  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');
  const [goals, setGoals] = useState<GoalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalVisible, setModalVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTarget, setNewTarget] = useState('1');
  const [newUnit, setNewUnit] = useState('session');
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);

  useEffect(() => {
    loadGoals();
  }, []);

  const loadGoals = async () => {
    try {
      setLoading(true);
      const res = await fetchMyGoals();
      const rawGoals = res?.data?.data || res?.data?.goals;
      if (Array.isArray(rawGoals)) {
        setGoals(
          rawGoals.map((g: any) => ({
            ...g,
            isCompleted: Boolean(g.isCompleted || g.status === 'completed'),
          }))
        );
      }
    } catch (_err) {
      Toast.show({ type: 'error', text1: 'Could not load goals', text2: 'Check your connection and retry.' });
    } finally {
      setLoading(false);
    }
  };

  const handleToggleGoal = async (goal: GoalItem) => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (_e) {}

    const isNowCompleted = !goal.isCompleted;
    const updated = goals.map((g) =>
      g._id === goal._id
        ? {
            ...g,
            isCompleted: isNowCompleted,
            currentValue: isNowCompleted ? g.targetValue : 0,
          }
        : g
    );
    setGoals(updated);

    try {
      await updateGoalApi(goal._id, {
        isCompleted: isNowCompleted,
        currentValue: isNowCompleted ? goal.targetValue : 0,
      });

      if (isNowCompleted) {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 2500);
        const xpRes = await earnXPAction(50, 'goal_completed', { goalId: goal._id });
        const awarded = xpRes?.data?.data?.xpEarned || 50;
        addXP(awarded);
        Toast.show({
          type: 'success',
          text1: 'Goal Accomplished! 🎯',
          text2: `+${awarded} XP awarded for completing "${goal.title}".`,
        });
      }
    } catch (_e) {
      Toast.show({ type: 'error', text1: 'Update Failed', text2: 'Could not update goal on server.' });
    }
  };

  const handleIncrementGoal = async (goal: GoalItem) => {
    const nextVal = Math.min(goal.targetValue, (goal.currentValue || 0) + 1);
    const completedNow = nextVal >= goal.targetValue;
    setGoals((prev) =>
      prev.map((g) =>
        g._id === goal._id ? { ...g, currentValue: nextVal, isCompleted: completedNow } : g
      )
    );
    try {
      await updateGoalApi(goal._id, { currentValue: nextVal, isCompleted: completedNow });
      if (completedNow) {
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 2500);
        const xpRes = await earnXPAction(50, 'goal_completed', { goalId: goal._id });
        const awarded = xpRes?.data?.data?.xpEarned || 50;
        addXP(awarded);
        Toast.show({ type: 'success', text1: 'Goal Completed!', text2: `+${awarded} XP earned!` });
      }
    } catch (_e) {}
  };

  const handleCreateGoal = async () => {
    if (!newTitle.trim()) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (_e) {}
    try {
      const goalPayload = {
        title: newTitle.trim(),
        targetValue: Math.max(1, parseInt(newTarget, 10) || 1),
        unit: newUnit.trim() || 'session',
        category: userType === 'non-smoker' ? 'fitness' : 'recovery',
      };

      const res = await createGoalApi(goalPayload);
      const createdGoal = res?.data?.data || res?.data?.goal;
      if (createdGoal) {
        setGoals((prev) => [{ ...createdGoal, isCompleted: false }, ...prev]);
        setModalVisible(false);
        setNewTitle('');

        Toast.show({
          type: 'success',
          text1: 'Goal Added! 📝',
          text2: 'Track your daily progress and earn XP.',
        });
      }
    } catch (_e) {
      Toast.show({ type: 'error', text1: 'Create Failed', text2: 'Could not save goal.' });
      setModalVisible(false);
    }
  };

  const handleGenerateAiGoals = async () => {
    try {
      setLoadingAi(true);
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      } catch (_e) {}

      const res = await runGoalsAgent({ goalsCount: goals.length, userType });
      const payload = res?.data?.data || res?.data;
      const newAnalysis = payload?.analysis || payload?.summary;

      if (newAnalysis) setAiAnalysis(newAnalysis);

      const serverGoals = payload?.goals;
      if (Array.isArray(serverGoals) && serverGoals.length > 0) {
        const mapped: GoalItem[] = serverGoals.map((g: any, i: number) => ({
          _id: g._id || `ai_g_${Date.now()}_${i}`,
          title: g.title,
          description: g.description || '',
          targetValue: g.targetValue || 1,
          currentValue: g.currentValue || 0,
          unit: g.unit || 'session',
          category: g.category || (userType === 'non-smoker' ? 'fitness' : 'recovery'),
          isCompleted: Boolean(g.isCompleted || g.status === 'completed'),
          aiSuggested: true,
        }));
        setGoals((prev) => [...mapped, ...prev]);
        setShowConfetti(true);
        setTimeout(() => setShowConfetti(false), 3000);
        Toast.show({
          type: 'success',
          text1: 'Agentic AI Goals Ready',
          text2: `${mapped.length} tailored missions saved to your tracker.`,
        });
      } else {
        Toast.show({ type: 'info', text1: 'Agent Unavailable', text2: 'Create a custom goal manually.' });
      }
    } catch (_err) {
      Toast.show({ type: 'error', text1: 'Agent Error', text2: 'Could not synthesize goals right now.' });
    } finally {
      setLoadingAi(false);
    }
  };

  const triggerAiAgent = () => {
    handleGenerateAiGoals();
  };

  const activeGoals = goals.filter((g) => !g.isCompleted);
  const completedGoals = goals.filter((g) => g.isCompleted);
  const displayedGoals = activeTab === 'active' ? activeGoals : completedGoals;

  return (
    <SafeAreaView style={styles.container}>
      {showConfetti && (
        <ConfettiCannon
          count={80}
          origin={{ x: 200, y: 0 }}
          autoStart={true}
          fadeOut={true}
        />
      )}

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => safeGoBack()}>
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Agentic AI Goal Planner</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setModalVisible(true)}
        >
          <Ionicons name="add" size={22} color={COLORS.bg} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Agentic AI Recalibration Card */}
        <Card accent="primary" style={styles.aiCard}>
          <View style={styles.aiHeader}>
            <View style={[styles.aiIconBox, { backgroundColor: COLORS.primaryGlow }]}>
              <MaterialCommunityIcons name="robot" size={24} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.aiLabel}>AGENTIC AI GOAL AGENT</Text>
              <Text style={styles.aiTitle}>Adaptive Daily Synthesis</Text>
            </View>
            <TouchableOpacity
              style={styles.recalibrateBtn}
              onPress={triggerAiAgent}
              disabled={loadingAi}
            >
              {loadingAi ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : (
                <Text style={styles.recalibrateText}>Evaluate ✨</Text>
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.aiText}>
            {aiAnalysis ||
              "Your Agentic AI evaluates your check-ins, step trends, and craving logs to recommend tailored daily goals."}
          </Text>

          {/* Prominent Auto-Generate Button */}
          <TouchableOpacity
            style={styles.generateAiBtn}
            onPress={handleGenerateAiGoals}
            disabled={loadingAi}
            activeOpacity={0.8}
          >
            <Ionicons name="sparkles" size={16} color={COLORS.bg} />
            <Text style={styles.generateAiBtnText}>
              {loadingAi ? "Synthesizing Daily Protocol..." : "Auto-Generate 3 AI Goals"}
            </Text>
          </TouchableOpacity>
        </Card>

        {/* Tab Switcher */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'active' && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab('active');
              try { Haptics.selectionAsync(); } catch (_e) {}
            }}
          >
            <Text style={[styles.tabText, activeTab === 'active' && styles.tabTextActive]}>
              Active Goals ({activeGoals.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'completed' && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab('completed');
              try { Haptics.selectionAsync(); } catch (_e) {}
            }}
          >
            <Text style={[styles.tabText, activeTab === 'completed' && styles.tabTextActive]}>
              Completed ({completedGoals.length})
            </Text>
          </TouchableOpacity>
        </View>

        {/* Goals List */}
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : displayedGoals.length === 0 ? (
          <EmptyState
            title={activeTab === 'active' ? 'No Active Goals Yet' : 'No Completed Goals Yet'}
            description={
              activeTab === 'active'
                ? 'Tap Auto-Generate AI Goals or + to create your first milestone.'
                : 'Complete active goals to earn XP and see them here.'
            }
            actionLabel={activeTab === 'active' ? 'Add Goal' : undefined}
            onAction={activeTab === 'active' ? () => setModalVisible(true) : undefined}
          />
        ) : (
        <View style={styles.goalsList}>
          {displayedGoals.map((goal) => {
            const ratio = Math.min(1, goal.currentValue / (goal.targetValue || 1));
            return (
              <Card key={goal._id} style={styles.goalCard}>
                <TouchableOpacity
                  style={styles.goalRow}
                  activeOpacity={0.8}
                  onPress={() => handleToggleGoal(goal)}
                >
                  <View
                    style={[
                      styles.checkbox,
                      goal.isCompleted && styles.checkboxActive,
                    ]}
                  >
                    {goal.isCompleted && (
                      <Ionicons name="checkmark" size={16} color={COLORS.bg} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.goalTitle,
                        goal.isCompleted && styles.goalTitleDone,
                      ]}
                    >
                      {goal.title}
                    </Text>
                    <Text style={styles.goalProgressSub}>
                      {goal.currentValue} / {goal.targetValue} {goal.unit}
                    </Text>
                  </View>
                  {!goal.isCompleted && goal.targetValue > 1 && (
                    <TouchableOpacity
                      onPress={() => handleIncrementGoal(goal)}
                      style={{
                        paddingHorizontal: 10,
                        paddingVertical: 5,
                        borderRadius: RADIUS.sm,
                        backgroundColor: COLORS.primaryDim,
                        marginRight: 6,
                      }}
                    >
                      <Text style={{ color: COLORS.primary, fontWeight: '700', fontSize: 12 }}>+1</Text>
                    </TouchableOpacity>
                  )}
                  <Badge text={goal.category} variant="primary" size="sm" />
                </TouchableOpacity>

                {/* Micro Progress Bar */}
                <View style={styles.miniBarTrack}>
                  <View
                    style={[
                      styles.miniBarFill,
                      { width: `${Math.round(ratio * 100)}%` },
                    ]}
                  />
                </View>
              </Card>
            );
          })}
        </View>
        )}
      </ScrollView>

      {/* Add Goal Modal */}
      <Modal visible={modalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card accent="primary" style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeading}>Set a New Micro-Goal</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={24} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.input}
              value={newTitle}
              onChangeText={setNewTitle}
              placeholder="e.g. Walk 8,000 steps on Dandi trail..."
              placeholderTextColor={COLORS.textMuted}
            />

            <View style={styles.inputRow}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                keyboardType="numeric"
                value={newTarget}
                onChangeText={setNewTarget}
                placeholder="Target (e.g. 8000)"
                placeholderTextColor={COLORS.textMuted}
              />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                value={newUnit}
                onChangeText={setNewUnit}
                placeholder="Unit (e.g. steps)"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>

            <Button
              title="Save & Activate Goal"
              onPress={handleCreateGoal}
              variant="primary"
              fullWidth
              style={{ marginTop: SPACING.md }}
            />
          </Card>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceBorder,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...TYPOGRAPHY.heading3,
    color: COLORS.textPrimary,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    paddingBottom: 60,
  },
  aiCard: {
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  aiIconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiLabel: {
    ...TYPOGRAPHY.label,
    color: COLORS.primary,
  },
  aiTitle: {
    ...TYPOGRAPHY.heading3,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  recalibrateBtn: {
    backgroundColor: COLORS.primaryGlow,
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  recalibrateText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  aiText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginBottom: SPACING.sm,
  },
  generateAiBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm + 2,
    marginTop: SPACING.xs,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  generateAiBtnText: {
    color: COLORS.bg,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: 4,
    marginBottom: SPACING.md,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: SPACING.sm,
    alignItems: 'center',
    borderRadius: RADIUS.md,
  },
  tabBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  tabText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  tabTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  goalsList: {
    gap: SPACING.sm,
  },
  goalCard: {
    padding: SPACING.md,
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: COLORS.surfaceBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  goalTitle: {
    ...TYPOGRAPHY.heading3,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  goalTitleDone: {
    textDecorationLine: 'line-through',
    color: COLORS.textMuted,
  },
  goalProgressSub: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  miniBarTrack: {
    height: 4,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    marginTop: SPACING.sm,
  },
  miniBarFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.full,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  modalCard: {
    width: '100%',
    padding: SPACING.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  modalHeading: {
    ...TYPOGRAPHY.heading2,
    fontSize: 18,
    color: COLORS.textPrimary,
  },
  input: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    color: COLORS.textPrimary,
    fontSize: 14,
    marginBottom: SPACING.sm,
  },
  inputRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
});
