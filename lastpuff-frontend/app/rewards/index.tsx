import React, { useState, useEffect, useCallback } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Toast from 'react-native-toast-message';
import { COLORS, TYPOGRAPHY, SPACING, RADIUS } from '../../constants/theme';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';
import { fetchXPStats, fetchRewardsStore, fetchAchievements, redeemStoreReward } from '../../services/api';
import { safeGoBack } from '../../utils/navigation';

interface AchievementItem {
  id: string;
  name: string;
  description: string;
  icon: string;
  unlocked: boolean;
  unlockedAt?: string;
}

interface StoreItem {
  id: string;
  title: string;
  partner: string;
  costXP: number;
  discount: string;
  category: string;
  icon: string;
}

export default function RewardsScreen() {
  const router = useRouter();

  const [storeItems, setStoreItems] = useState<StoreItem[]>([]);
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [activeTab, setActiveTab] = useState<'achievements' | 'store'>('store');
  const [loading, setLoading] = useState(true);
  const [xp, setXp] = useState(0);
  const [level, setLevel] = useState(1);
  const [levelTitle, setLevelTitle] = useState('Smoke-Free Warrior');
  const [nextLevelXP, setNextLevelXP] = useState(500);
  const [redeemedCode, setRedeemedCode] = useState<string | null>(null);
  const [redeemingItem, setRedeemingItem] = useState<StoreItem | null>(null);

  const loadRewardsData = useCallback(async () => {
    try {
      setLoading(true);
      const [xpRes, storeRes, achRes] = await Promise.allSettled([
        fetchXPStats(),
        fetchRewardsStore(),
        fetchAchievements(),
      ]);

      if (xpRes.status === 'fulfilled' && xpRes.value?.data) {
        const d = xpRes.value.data?.data || xpRes.value.data;
        setXp(d.xp ?? 0);
        setLevel(d.level ?? 1);
        setLevelTitle(d.levelName || 'Smoke-Free Warrior');
        if (d.nextLevel?.minXP) setNextLevelXP(d.nextLevel.minXP);
      }

      if (storeRes.status === 'fulfilled' && storeRes.value?.data) {
        const payload = storeRes.value.data?.data || storeRes.value.data;
        const items = payload?.items || (Array.isArray(payload) ? payload : []);
        if (Array.isArray(items)) {
          setStoreItems(
            items.map((i: any) => ({
              id: i.id || i._id,
              title: i.name || i.title,
              partner: i.category || 'Swadeshi',
              costXP: i.xpCost || i.costXP || 500,
              discount: i.description?.slice(0, 22) || 'REWARD',
              category: i.category || 'General',
              icon: i.category === 'fitness' ? 'dumbbell' : i.category === 'partner' ? 'store' : 'gift',
            }))
          );
        }
      }

      if (achRes.status === 'fulfilled' && achRes.value?.data) {
        const payload = achRes.value.data?.data || achRes.value.data;
        const achs = payload?.achievements || (Array.isArray(payload) ? payload : []);
        if (Array.isArray(achs)) {
          setAchievements(
            achs.map((a: any) => ({
              id: a.id,
              name: a.name,
              description: a.description,
              icon: a.icon || 'medal',
              unlocked: Boolean(a.unlocked),
              unlockedAt: a.unlockedAt,
            }))
          );
        }
      }
    } catch (_e) {
      Toast.show({ type: 'error', text1: 'Failed to load rewards', text2: 'Pull down or tap retry.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRewardsData();
  }, [loadRewardsData]);

  const handleRedeem = async (item: StoreItem) => {
    if (xp < item.costXP) {
      Toast.show({
        type: 'error',
        text1: 'Insufficient XP',
        text2: `You need ${item.costXP - xp} more XP to redeem this coupon.`,
      });
      return;
    }

    try {
      const res = await redeemStoreReward(item.id);
      const data = res.data?.data || res.data;
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (_e) {}
      const code = data?.couponCode || data?.code;
      if (!code) {
        throw new Error('Server did not return a voucher code.');
      }
      if (data?.remainingXP !== undefined) {
        setXp(data.remainingXP);
      } else {
        setXp((prev) => Math.max(0, prev - item.costXP));
      }
      setRedeemingItem(item);
      setRedeemedCode(code);
      Toast.show({
        type: 'success',
        text1: 'Reward Redeemed!',
        text2: `Your voucher code is ready: ${code}`,
      });
    } catch (err: any) {
      const msg = err.response?.data?.error?.message || err.message || 'Failed to redeem coupon';
      Toast.show({
        type: 'error',
        text1: 'Redemption Failed',
        text2: msg,
      });
    }
  };

  const progressPercent = Math.min(100, Math.round((xp / Math.max(1, nextLevelXP)) * 100));

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => safeGoBack()}>
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Swadeshi Rewards & XP</Text>
        <View style={styles.xpPill}>
          <FontAwesome5 name="coins" size={14} color={COLORS.accent} />
          <Text style={styles.xpPillText}>{xp} XP</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Level Card */}
        <Card accent="primary" style={styles.levelCard}>
          <View style={styles.levelHeader}>
            <View style={[styles.levelIconBox, { backgroundColor: COLORS.primaryGlow }]}>
              <Ionicons name="trophy" size={28} color={COLORS.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.levelTag}>LEVEL {level}</Text>
              <Text style={styles.levelTitle}>{levelTitle}</Text>
            </View>
            <Text style={styles.levelPercent}>{progressPercent}%</Text>
          </View>

          {/* Progress Bar */}
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${progressPercent}%` }]} />
          </View>
          <Text style={styles.levelSub}>
            {xp} / {nextLevelXP} XP to Level {level + 1}
          </Text>
        </Card>

        {/* Tab Switcher */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'store' && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab('store');
              try {
                Haptics.selectionAsync();
              } catch (_e) {}
            }}
          >
            <Text style={[styles.tabText, activeTab === 'store' && styles.tabTextActive]}>
              Rewards Store 🛍️
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'achievements' && styles.tabBtnActive]}
            onPress={() => {
              setActiveTab('achievements');
              try {
                Haptics.selectionAsync();
              } catch (_e) {}
            }}
          >
            <Text style={[styles.tabText, activeTab === 'achievements' && styles.tabTextActive]}>
              Achievements 🎖️
            </Text>
          </TouchableOpacity>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : (
        <>
        {/* Store Tab */}
        {activeTab === 'store' && (
          storeItems.length === 0 ? (
            <EmptyState
              title="Store Unavailable"
              description="Could not load partner rewards right now."
              actionLabel="Retry"
              onAction={loadRewardsData}
            />
          ) : (
          <View style={styles.storeGrid}>
            {storeItems.map((item) => {
              const canAfford = xp >= item.costXP;
              return (
                <Card key={item.id} style={styles.storeItemCard}>
                  <View style={styles.storeHeader}>
                    <View style={[styles.storeIconBox, { backgroundColor: COLORS.surfaceElevated }]}>
                      <FontAwesome5 name={item.icon as any} size={20} color={COLORS.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.partnerName}>{item.partner}</Text>
                      <Text style={styles.storeTitle}>{item.title}</Text>
                    </View>
                    <Badge text={item.discount} variant="success" size="sm" />
                  </View>

                  <View style={styles.storeFooter}>
                    <View style={styles.costBox}>
                      <FontAwesome5 name="coins" size={12} color={COLORS.accent} />
                      <Text style={styles.costText}>{item.costXP} XP</Text>
                    </View>
                    <TouchableOpacity
                      style={[
                        styles.redeemBtn,
                        !canAfford && styles.redeemBtnDisabled,
                      ]}
                      onPress={() => handleRedeem(item)}
                      disabled={!canAfford}
                    >
                      <Text style={[styles.redeemBtnText, !canAfford && { color: COLORS.textMuted }]}>
                        {canAfford ? 'Redeem Coupon' : 'Locked 🔒'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </Card>
              );
            })}
          </View>
          )
        )}

        {/* Achievements Tab */}
        {activeTab === 'achievements' && (
          achievements.length === 0 ? (
            <EmptyState
              title="No Achievements Loaded"
              description="Complete tasks and check-ins to unlock badges."
              actionLabel="Retry"
              onAction={loadRewardsData}
            />
          ) : (
          <View style={styles.achievementsGrid}>
            {achievements.map((ach) => (
              <Card
                key={ach.id}
                style={{
                  ...styles.achCard,
                  ...(ach.unlocked ? {} : { opacity: 0.55 }),
                }}
              >
                <View style={[styles.achIconBox, { backgroundColor: ach.unlocked ? COLORS.primaryGlow : COLORS.surfaceElevated }]}>
                  <Text style={{ fontSize: 22 }}>{ach.icon && ach.icon.length <= 4 ? ach.icon : "🏅"}</Text>
                </View>
                <Text style={styles.achName}>{ach.name}</Text>
                <Text style={styles.achDesc}>{ach.description}</Text>
                {ach.unlocked ? (
                  <View style={styles.unlockedPill}>
                    <Text style={styles.unlockedText}>UNLOCKED ✓</Text>
                  </View>
                ) : (
                  <View style={styles.lockedPill}>
                    <Text style={styles.lockedText}>LOCKED 🔒</Text>
                  </View>
                )}
              </Card>
            ))}
          </View>
          )
        )}
        </>
        )}
      </ScrollView>

      {/* Redeemed Coupon Modal */}
      <Modal visible={!!redeemedCode} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Card accent="primary" style={styles.modalCard}>
            <Text style={{ fontSize: 50, marginBottom: 8 }}>🎁</Text>
            <Text style={styles.modalHeading}>Coupon Unlocked!</Text>
            <Text style={styles.modalSub}>
              Use this voucher on {redeemingItem?.partner}'s official store/app at checkout.
            </Text>

            <View style={styles.codeBox}>
              <Text style={styles.codeText}>{redeemedCode}</Text>
            </View>

            <Button
              title="Done"
              onPress={() => setRedeemedCode(null)}
              variant="primary"
              fullWidth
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
  xpPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: COLORS.accent,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.full,
  },
  xpPillText: {
    color: COLORS.accent,
    fontWeight: '800',
    fontSize: 13,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    paddingBottom: 60,
  },
  levelCard: {
    padding: SPACING.md,
    marginBottom: SPACING.lg,
  },
  levelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  levelIconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelTag: {
    ...TYPOGRAPHY.label,
    color: COLORS.primary,
  },
  levelTitle: {
    ...TYPOGRAPHY.heading3,
    color: COLORS.textPrimary,
  },
  levelPercent: {
    ...TYPOGRAPHY.heading3,
    color: COLORS.primary,
  },
  barTrack: {
    height: 8,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
    marginVertical: SPACING.xs,
  },
  barFill: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.full,
  },
  levelSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 2,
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
  storeGrid: {
    gap: SPACING.sm,
  },
  storeItemCard: {
    padding: SPACING.md,
  },
  storeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.sm,
  },
  storeIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  partnerName: {
    ...TYPOGRAPHY.label,
    color: COLORS.textMuted,
  },
  storeTitle: {
    ...TYPOGRAPHY.heading3,
    fontSize: 14,
    color: COLORS.textPrimary,
  },
  storeFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
    paddingTop: SPACING.xs + 4,
  },
  costBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  costText: {
    color: COLORS.accent,
    fontWeight: '800',
    fontSize: 14,
  },
  redeemBtn: {
    backgroundColor: COLORS.primaryGlow,
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  redeemBtnDisabled: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.surfaceBorder,
  },
  redeemBtnText: {
    color: COLORS.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  achievementsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  achCard: {
    width: '48%',
    padding: SPACING.md,
    alignItems: 'center',
  },
  achIconBox: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  achName: {
    ...TYPOGRAPHY.heading3,
    fontSize: 13,
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginBottom: 2,
  },
  achDesc: {
    ...TYPOGRAPHY.caption,
    fontSize: 11,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 14,
    marginBottom: SPACING.xs,
  },
  unlockedPill: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  unlockedText: {
    color: COLORS.success,
    fontSize: 9,
    fontWeight: '800',
  },
  lockedPill: {
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  lockedText: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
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
    alignItems: 'center',
    padding: SPACING.lg,
  },
  modalHeading: {
    ...TYPOGRAPHY.heading2,
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  modalSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: SPACING.md,
  },
  codeBox: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.lg,
    marginBottom: SPACING.lg,
  },
  codeText: {
    color: COLORS.primary,
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 2,
  },
});
