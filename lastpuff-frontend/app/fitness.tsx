import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import ConfettiCannon from 'react-native-confetti-cannon';
import { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOWS } from '../constants/theme';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import SectionHeader from '../components/ui/SectionHeader';
import { fetchFitnessPlan, earnXPAction } from '../services/api';
import { useUser } from '../context/UserContext';
import { safeGoBack } from '../utils/navigation';

const { width } = Dimensions.get('window');

// ─── Data Types ─────────────────────────────────────────────────────────────
interface Exercise {
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  completed?: boolean;
}

interface DayPlan {
  day: string;
  title: string;
  focus: string;
  durationMin: number;
  exercises: Exercise[];
}

interface SportInfo {
  id: string;
  name: string;
  emoji: string;
  category: string;
  drills: { name: string; focus: string; duration: string }[];
}

interface RecoveryRoutine {
  id: string;
  title: string;
  level: string;
  duration: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  tagline: string;
  steps: { title: string; duration: string; description: string }[];
}

// ─── Constants ──────────────────────────────────────────────────────────────
const DEFAULT_SCHEDULE: DayPlan[] = [
  {
    day: 'Mon',
    title: 'Push Power & Chest',
    focus: 'Chest, Shoulders & Triceps',
    durationMin: 45,
    exercises: [
      { name: 'Standard Push-ups', sets: 4, reps: '15 reps', restSec: 60 },
      { name: 'Dumbbell Incline Press', sets: 3, reps: '10-12 reps', restSec: 90 },
      { name: 'Overhead Shoulder Press', sets: 3, reps: '12 reps', restSec: 60 },
      { name: 'Tricep Dips', sets: 3, reps: '15 reps', restSec: 45 },
    ],
  },
  {
    day: 'Tue',
    title: 'Pull Strength & Back',
    focus: 'Lats, Rhomboids & Biceps',
    durationMin: 45,
    exercises: [
      { name: 'Pull-ups / Inverted Rows', sets: 4, reps: '8-10 reps', restSec: 90 },
      { name: 'Bent-over Dumbbell Rows', sets: 4, reps: '12 reps', restSec: 60 },
      { name: 'Face Pulls / Band Pull-aparts', sets: 3, reps: '15 reps', restSec: 45 },
      { name: 'Bicep Hammer Curls', sets: 3, reps: '12 reps', restSec: 45 },
    ],
  },
  {
    day: 'Wed',
    title: 'Aerobic Reset & VO2 Max',
    focus: 'Cardiovascular Circulation & Recovery',
    durationMin: 35,
    exercises: [
      { name: 'Zone-2 Steady Jog / Brisk Walk', sets: 1, reps: '25 mins', restSec: 0 },
      { name: 'Thoracic Extension Mobilization', sets: 3, reps: '10 reps', restSec: 30 },
      { name: '4-7-8 Cooldown Breathing', sets: 1, reps: '5 mins', restSec: 0 },
    ],
  },
  {
    day: 'Thu',
    title: 'Lower Body & Kinetic Power',
    focus: 'Quads, Glutes & Hamstrings',
    durationMin: 50,
    exercises: [
      { name: 'Goblet Squats / Bodyweight Squats', sets: 4, reps: '15 reps', restSec: 75 },
      { name: 'Walking Lunges', sets: 3, reps: '12 per leg', restSec: 60 },
      { name: 'Romanian Deadlifts', sets: 3, reps: '12 reps', restSec: 90 },
      { name: 'Standing Calf Raises', sets: 4, reps: '20 reps', restSec: 45 },
    ],
  },
  {
    day: 'Fri',
    title: 'Core Stability & Agility',
    focus: 'Abdominals, Obliques & Posterior Chain',
    durationMin: 35,
    exercises: [
      { name: 'Hollow Body Hold', sets: 4, reps: '30 sec', restSec: 45 },
      { name: 'Pallof Press / Side Plank', sets: 3, reps: '40 sec/side', restSec: 45 },
      { name: 'Mountain Climbers', sets: 4, reps: '30 sec', restSec: 30 },
      { name: 'Bird-Dog Contralateral Holds', sets: 3, reps: '12 per side', restSec: 30 },
    ],
  },
  {
    day: 'Sat',
    title: 'Full Body Functional Circuit',
    focus: 'Stamina, Coordination & Work Capacity',
    durationMin: 40,
    exercises: [
      { name: 'Kettlebell / Dumbbell Swings', sets: 4, reps: '15 reps', restSec: 60 },
      { name: 'Burpees / Sprawls', sets: 3, reps: '10 reps', restSec: 60 },
      { name: 'Farmer Carry Walks', sets: 4, reps: '40 meters', restSec: 60 },
    ],
  },
  {
    day: 'Sun',
    title: 'Rest, Mobility & Nature Walk',
    focus: 'Nervous System Recovery & Active Rest',
    durationMin: 30,
    exercises: [
      { name: 'Casual Nature Walk', sets: 1, reps: '30 mins', restSec: 0 },
      { name: 'Full Body Foam Rolling', sets: 1, reps: '15 mins', restSec: 0 },
    ],
  },
];

const SPORTS_DATABASE: SportInfo[] = [
  {
    id: 'cricket',
    name: 'Cricket Performance',
    emoji: '🏏',
    category: 'Batting / Fast Bowling Power',
    drills: [
      { name: 'Rotational Med-Ball Slams', focus: 'Torque & Core Power for boundary hitting', duration: '4 sets × 10' },
      { name: 'Shoulder Deceleration Band Pulls', focus: 'Rotator cuff defense for pace bowling', duration: '3 sets × 15' },
      { name: 'Single-Leg Lateral Bounds', focus: 'Crease jumping & quick single acceleration', duration: '4 sets × 8/leg' },
    ],
  },
  {
    id: 'running',
    name: 'Endurance Running',
    emoji: '🏃',
    category: '5K / 10K / Half Marathon Pacing',
    drills: [
      { name: 'Tempo Strides & Hill Repeats', focus: 'VO2 Max & Lactate Threshold', duration: '6 × 200m' },
      { name: 'A-Skips & B-Skips Technique', focus: 'Midfoot strike mechanics & cadence', duration: '3 × 40m' },
      { name: 'Single-Leg Calf Raises', focus: 'Achilles tendon resilience', duration: '3 sets × 20' },
    ],
  },
  {
    id: 'badminton',
    name: 'Badminton & Racket Sports',
    emoji: '🏸',
    category: 'Smash Power & Court Footwork',
    drills: [
      { name: 'Split-Step Reaction Drills', focus: 'Sub-second first step reaction time', duration: '5 mins' },
      { name: 'Forearm Pronation & Wrist Snaps', focus: 'Steep smash velocity', duration: '4 sets × 20' },
      { name: 'Shadow Corner Lunges', focus: 'Court coverage endurance', duration: '4 sets × 12' },
    ],
  },
  {
    id: 'kabaddi',
    name: 'Kabaddi Conditioning',
    emoji: '🤼',
    category: 'Explosive Tackling & Raid Agility',
    drills: [
      { name: 'Explosive Bear Crawls', focus: 'Shoulder stability & ground power', duration: '4 × 20m' },
      { name: 'Broad Jump to Sprint', focus: 'Raid evasion sudden burst speed', duration: '5 reps' },
      { name: 'Heavy Farmer Walks', focus: 'Ankle hold grip & body trapping strength', duration: '4 × 40m' },
    ],
  },
  {
    id: 'football',
    name: 'Football / Soccer',
    emoji: '⚽',
    category: '90-Min Stamina & Match Agility',
    drills: [
      { name: 'T-Drill Cone Sprints', focus: 'Multidirectional change of direction', duration: '5 cycles' },
      { name: 'Nordic Hamstring Curls', focus: 'Sprint injury prevention', duration: '3 sets × 8' },
      { name: 'Box-to-Box Interval Sprints', focus: 'Match stamina conditioning', duration: '8 × 60m' },
    ],
  },
];

const RECOVERY_ROUTINES: RecoveryRoutine[] = [
  {
    id: 'beginner',
    title: 'Beginner Lung Restoration',
    level: 'Week 1–2',
    duration: '10 mins',
    icon: 'walk-outline',
    color: '#39FF14',
    tagline: 'Light exercise reduces immediate nicotine cravings by 30%.',
    steps: [
      {
        title: '5-Minute Gentle Walk',
        duration: '5 min',
        description: 'Brisk natural cadence to stimulate oxygen exchange and reduce restlessness.',
      },
      {
        title: '10 Deep Diaphragmatic Breaths',
        duration: '3 min',
        description: 'Expand lower ribs fully to re-open collapsed bronchial pathways.',
      },
      {
        title: 'Light Upper Body Stretching',
        duration: '2 min',
        description: 'Shoulder rolls and chest openers to alleviate posture tension from withdrawal.',
      },
    ],
  },
  {
    id: 'intermediate',
    title: 'Circulation & Stamina Boost',
    level: 'Week 2–4',
    duration: '25 mins',
    icon: 'fitness-outline',
    color: '#00F0FF',
    tagline: 'Cardiovascular rehabilitation increases dopamine and speeds detox.',
    steps: [
      {
        title: '15-Minute Brisk Walk / Jog',
        duration: '15 min',
        description: 'Elevate your heart rate into Zone 2 to burn off stress hormones.',
      },
      {
        title: '5-Minute Core & Yoga Flow',
        duration: '5 min',
        description: 'Sun salutations and downward dog to stabilize your core and spine.',
      },
      {
        title: 'Hydration Recovery & Reset',
        duration: '5 min',
        description: 'Electrolyte rehydration and resting breathing protocol.',
      },
    ],
  },
  {
    id: 'advanced',
    title: 'Peak Lung Capacity & Power',
    level: 'Week 4+',
    duration: '40 mins',
    icon: 'barbell-outline',
    color: '#FF0055',
    tagline: 'Achieve athletic endurance milestones with complete smoke-free oxygen efficiency.',
    steps: [
      {
        title: '20-Minute High Cadence Interval Running',
        duration: '20 min',
        description: 'Interval repeats to push VO2 max above pre-smoking baseline levels.',
      },
      {
        title: '15-Minute Calisthenics Strength Circuit',
        duration: '15 min',
        description: 'Push-ups, pull-ups, squats and bodyweight isometric holds.',
      },
      {
        title: 'Pranayama Cooldown',
        duration: '5 min',
        description: 'Anulom Vilom and Kapalbhati breathwork for diaphragm strengthening.',
      },
    ],
  },
];

export default function FitnessHubScreen() {
  const router = useRouter();
  const { addXP } = useUser();

  const [activeTab, setActiveTab] = useState<'schedule' | 'athletes' | 'recovery'>('schedule');

  // Schedule state
  const [schedule, setSchedule] = useState<DayPlan[]>(DEFAULT_SCHEDULE);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);

  // Athletes state
  const [selectedSport, setSelectedSport] = useState<SportInfo>(SPORTS_DATABASE[0]);

  // Recovery routine modal
  const [selectedRecovery, setSelectedRecovery] = useState<RecoveryRoutine | null>(null);

  const activeDay = schedule[selectedDayIndex] || schedule[0];

  const toggleExercise = (exIdx: number) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (_e) {}

    const updated = [...schedule];
    const currentDay = updated[selectedDayIndex];
    const target = currentDay.exercises[exIdx];
    const wasCompleted = target.completed;
    target.completed = !wasCompleted;

    setSchedule(updated);

    if (!wasCompleted) {
      addXP(10);
      Toast.show({
        type: 'success',
        text1: 'Set Completed! 💪',
        text2: `+10 XP earned for ${target.name}`,
      });

      // Check if all exercises on this day are done
      const allDone = currentDay.exercises.every((e) => e.completed);
      if (allDone) {
        setShowConfetti(true);
        try {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (_e) {}
        earnXPAction(30, 'workout_completed', { day: currentDay.day }).catch(() => {});
        addXP(30);
        Toast.show({
          type: 'success',
          text1: '🏆 Workout Complete!',
          text2: `You conquered ${currentDay.title}! +30 Bonus XP!`,
        });
      }
    }
  };

  const handleGenerateAiPlan = async () => {
    setGeneratingAi(true);
    try {
      try {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      } catch (_e) {}
      const res = await fetchFitnessPlan({ goal: 'hypertrophy_endurance', level: 'intermediate', daysPerWeek: 5 });
      if (res?.data?.plan?.weeklyPlan && Array.isArray(res.data.plan.weeklyPlan)) {
        const aiSchedule: DayPlan[] = res.data.plan.weeklyPlan.map((d: any) => ({
          day: d.day || 'Day',
          title: d.workout?.name || 'Full Body Protocol',
          focus: 'Personalized AI Fitness Matrix',
          durationMin: parseInt(d.workout?.totalDuration, 10) || 40,
          exercises: (d.workout?.exercises || []).map((e: any) => ({
            name: e.name,
            sets: Number(e.sets) || 3,
            reps: String(e.reps || '12 reps'),
            restSec: 60,
          })),
        }));
        setSchedule(aiSchedule);
        Toast.show({
          type: 'success',
          text1: '✨ AI Schedule Synced!',
          text2: 'Your custom weekly split is now live.',
        });
      }
    } catch (err) {
      console.warn('AI schedule fetch error:', err);
      Toast.show({
        type: 'error',
        text1: 'Sync Notice',
        text2: 'Loaded default athletic conditioning schedule.',
      });
    } finally {
      setGeneratingAi(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => safeGoBack()}>
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sport Trainer & Conditioning</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'schedule' && styles.tabBtnActive]}
          onPress={() => setActiveTab('schedule')}
        >
          <Text style={[styles.tabText, activeTab === 'schedule' && styles.tabTextActive]}>
            Weekly Split 📅
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'athletes' && styles.tabBtnActive]}
          onPress={() => setActiveTab('athletes')}
        >
          <Text style={[styles.tabText, activeTab === 'athletes' && styles.tabTextActive]}>
            Athlete Lab ⚡
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'recovery' && styles.tabBtnActive]}
          onPress={() => setActiveTab('recovery')}
        >
          <Text style={[styles.tabText, activeTab === 'recovery' && styles.tabTextActive]}>
            Recovery 🫁
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* ── TAB 1: WEEKLY SCHEDULE ── */}
        {activeTab === 'schedule' && (
          <View>
            {/* Days Horizontal Carousel */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.daySelectorRow}>
              {schedule.map((d, idx) => {
                const isSelected = selectedDayIndex === idx;
                const completedCount = d.exercises.filter((e) => e.completed).length;
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[styles.dayCard, isSelected && styles.dayCardActive]}
                    onPress={() => setSelectedDayIndex(idx)}
                  >
                    <Text style={[styles.dayName, isSelected && styles.dayNameActive]}>{d.day}</Text>
                    <Text style={[styles.daySubtitle, isSelected && styles.daySubtitleActive]}>
                      {completedCount}/{d.exercises.length}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Active Day Overview Card */}
            <Card accent="secondary" style={styles.dayOverviewCard}>
              <View style={styles.dayOverviewHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.overviewTag}>{activeDay.day.toUpperCase()} WORKOUT</Text>
                  <Text style={styles.overviewTitle}>{activeDay.title}</Text>
                  <Text style={styles.overviewFocus}>{activeDay.focus}</Text>
                </View>
                <Badge text={`${activeDay.durationMin} MINS`} variant="primary" size="sm" />
              </View>
            </Card>

            {/* Exercise Checklist */}
            <SectionHeader title="Exercises & Sets" subtitle="Tap checkmark when each set is completed" />
            <View style={styles.exerciseList}>
              {activeDay.exercises.map((ex, exIdx) => (
                <Card key={exIdx} style={styles.exerciseCard}>
                  <TouchableOpacity style={styles.exerciseRow} onPress={() => toggleExercise(exIdx)}>
                    <View
                      style={[
                        styles.checkbox,
                        ex.completed && { backgroundColor: COLORS.secondary, borderColor: COLORS.secondary },
                      ]}
                    >
                      {ex.completed && <Ionicons name="checkmark" size={16} color="#FFF" />}
                    </View>
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={[styles.exerciseName, ex.completed && styles.completedText]}>
                        {ex.name}
                      </Text>
                      <Text style={styles.exerciseMeta}>
                        {ex.sets} Sets × {ex.reps} • {ex.restSec}s Rest
                      </Text>
                    </View>
                    <Badge text="+10 XP" variant={ex.completed ? 'success' : 'muted'} size="sm" />
                  </TouchableOpacity>
                </Card>
              ))}
            </View>

            {/* AI Generator CTA */}
            <Button
              title={generatingAi ? 'Generating AI Routine...' : 'Regenerate Custom AI Workout'}
              onPress={handleGenerateAiPlan}
              disabled={generatingAi}
              variant="secondary"
              fullWidth
              style={{ marginTop: SPACING.md }}
            />
          </View>
        )}

        {/* ── TAB 2: ATHLETES LAB ── */}
        {activeTab === 'athletes' && (
          <View>
            <Text style={styles.subSectionTitle}>Select Your Athletic Discipline</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sportsScroll}>
              {SPORTS_DATABASE.map((s) => {
                const isSelected = selectedSport.id === s.id;
                return (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.sportChip, isSelected && styles.sportChipActive]}
                    onPress={() => {
                      try {
                        Haptics.selectionAsync();
                      } catch (_e) {}
                      setSelectedSport(s);
                    }}
                  >
                    <Text style={styles.sportEmoji}>{s.emoji}</Text>
                    <Text style={[styles.sportChipText, isSelected && styles.sportChipTextActive]}>
                      {s.name.split(' ')[0]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Sport Drill Details */}
            <Card accent="secondary" style={styles.sportCard}>
              <View style={styles.sportHeader}>
                <Text style={styles.sportBigEmoji}>{selectedSport.emoji}</Text>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.sportName}>{selectedSport.name}</Text>
                  <Text style={styles.sportCategory}>{selectedSport.category}</Text>
                </View>
                <Badge text="PRO LAB" variant="secondary" size="sm" />
              </View>

              <View style={styles.drillsContainer}>
                {selectedSport.drills.map((drill, dIdx) => (
                  <View key={dIdx} style={styles.drillRow}>
                    <View style={styles.drillBullet}>
                      <Text style={styles.drillBulletText}>{dIdx + 1}</Text>
                    </View>
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.drillName}>{drill.name}</Text>
                      <Text style={styles.drillFocus}>{drill.focus}</Text>
                      <Text style={styles.drillDuration}>⏱️ {drill.duration}</Text>
                    </View>
                  </View>
                ))}
              </View>
            </Card>
          </View>
        )}

        {/* ── TAB 3: RECOVERY ROUTINES ── */}
        {activeTab === 'recovery' && (
          <View>
            <Text style={styles.subSectionTitle}>Respiratory & Nervous Recovery</Text>
            {RECOVERY_ROUTINES.map((routine) => (
              <Card key={routine.id} style={styles.recoveryCard}>
                <View style={styles.recoveryHeader}>
                  <View style={[styles.recoveryIconBox, { backgroundColor: `${routine.color}20` }]}>
                    <Ionicons name={routine.icon} size={24} color={routine.color} />
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <Badge text={routine.level} variant="primary" size="sm" style={{ alignSelf: 'flex-start' }} />
                    <Text style={styles.recoveryTitle}>{routine.title}</Text>
                    <Text style={styles.recoveryTagline}>{routine.tagline}</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.viewRoutineBtn}
                  onPress={() => setSelectedRecovery(routine)}
                >
                  <Text style={styles.viewRoutineText}>View {routine.duration} Routine →</Text>
                </TouchableOpacity>
              </Card>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Routine Detail Modal */}
      {selectedRecovery && (
        <Modal visible transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={styles.modalContainer}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>{selectedRecovery.title}</Text>
                <TouchableOpacity onPress={() => setSelectedRecovery(null)}>
                  <Ionicons name="close" size={24} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>
              <ScrollView style={{ marginTop: 12 }}>
                {selectedRecovery.steps.map((st, i) => (
                  <View key={i} style={styles.modalStepBox}>
                    <Text style={styles.modalStepTitle}>
                      {i + 1}. {st.title} ({st.duration})
                    </Text>
                    <Text style={styles.modalStepDesc}>{st.description}</Text>
                  </View>
                ))}
              </ScrollView>
              <Button
                title="Complete Guided Session (+30 XP)"
                variant="secondary"
                fullWidth
                onPress={async () => {
                  setSelectedRecovery(null);
                  try {
                    await earnXPAction(30, 'workout_completed', { routine: selectedRecovery.id });
                  } catch (_e) {}
                  addXP(30);
                  Toast.show({
                    type: 'success',
                    text1: 'Recovery Complete! 🫁',
                    text2: '+30 XP for respiratory rehabilitation.',
                  });
                }}
                style={{ marginTop: 16 }}
              />
            </View>
          </View>
        </Modal>
      )}

      {showConfetti && (
        <ConfettiCannon count={60} origin={{ x: width / 2, y: 0 }} fallSpeed={2500} fadeOut />
      )}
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
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceBorder,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  tabBar: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.surface,
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    backgroundColor: COLORS.surfaceElevated,
  },
  tabBtnActive: {
    backgroundColor: COLORS.primaryDim,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  tabText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  tabTextActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: 60,
  },
  daySelectorRow: {
    gap: 8,
    paddingBottom: SPACING.md,
  },
  dayCard: {
    width: 60,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
  },
  dayCardActive: {
    backgroundColor: COLORS.primaryGlow,
    borderColor: COLORS.primary,
  },
  dayName: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  dayNameActive: {
    color: COLORS.primary,
  },
  daySubtitle: {
    ...TYPOGRAPHY.caption,
    fontSize: 10,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  daySubtitleActive: {
    color: COLORS.primary,
  },
  dayOverviewCard: {
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  dayOverviewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  overviewTag: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primary,
    fontWeight: '700',
    letterSpacing: 1,
  },
  overviewTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  overviewFocus: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  exerciseList: {
    gap: 10,
    marginTop: SPACING.sm,
  },
  exerciseCard: {
    padding: SPACING.md,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
  exerciseName: {
    ...TYPOGRAPHY.bodyLarge,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  completedText: {
    textDecorationLine: 'line-through',
    color: COLORS.textMuted,
  },
  exerciseMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  subSectionTitle: {
    ...TYPOGRAPHY.bodyLarge,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: SPACING.sm,
  },
  sportsScroll: {
    gap: 8,
    paddingBottom: SPACING.md,
  },
  sportChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.surfaceBorder,
    gap: 6,
  },
  sportChipActive: {
    backgroundColor: COLORS.secondaryGlow,
    borderColor: COLORS.secondary,
  },
  sportEmoji: {
    fontSize: 16,
  },
  sportChipText: {
    ...TYPOGRAPHY.body,
    color: COLORS.textSecondary,
  },
  sportChipTextActive: {
    color: COLORS.secondary,
    fontWeight: '700',
  },
  sportCard: {
    padding: SPACING.md,
    marginTop: SPACING.xs,
  },
  sportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sportBigEmoji: {
    fontSize: 36,
  },
  sportName: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  sportCategory: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondary,
  },
  drillsContainer: {
    marginTop: SPACING.md,
    gap: 12,
  },
  drillRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: COLORS.surfaceElevated,
    padding: 12,
    borderRadius: RADIUS.md,
  },
  drillBullet: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.secondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  drillBulletText: {
    color: '#000',
    fontWeight: '700',
    fontSize: 12,
  },
  drillName: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  drillFocus: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  drillDuration: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondary,
    marginTop: 4,
    fontWeight: '600',
  },
  recoveryCard: {
    padding: SPACING.md,
    marginBottom: 12,
  },
  recoveryHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  recoveryIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recoveryTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  recoveryTagline: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  viewRoutineBtn: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
  },
  viewRoutineText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primary,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    padding: SPACING.lg,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    ...TYPOGRAPHY.h3,
    color: COLORS.textPrimary,
  },
  modalStepBox: {
    backgroundColor: COLORS.surfaceElevated,
    padding: 12,
    borderRadius: RADIUS.md,
    marginBottom: 8,
  },
  modalStepTitle: {
    ...TYPOGRAPHY.body,
    fontWeight: '700',
    color: COLORS.primary,
  },
  modalStepDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
});
