import React, { useEffect, useState } from 'react';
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
import { fetchRewardsStore, redeemStoreReward } from '../../services/api';
import { safeGoBack } from '../../utils/navigation';

interface PartnerDeal {
  id: string;
  name: string;
  category: string;
  discount: string;
  minXP: number;
  description: string;
  icon: string;
}

export default function PartnersScreen() {
  const router = useRouter();

  const [deals, setDeals] = useState<PartnerDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDeal, setSelectedDeal] = useState<PartnerDeal | null>(null);
  const [couponCode, setCouponCode] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetchRewardsStore();
        const payload = res.data?.data || res.data;
        const items = payload?.items || [];
        setDeals(
          items.map((item: any) => ({
            id: item.id,
            name: item.name,
            category: item.category || 'Partner',
            discount: 'PARTNER PERK',
            minXP: item.xpCost || 500,
            description: item.description,
            icon: item.category === 'fitness' ? 'dumbbell' : 'store',
          }))
        );
      } catch (_err) {
        setDeals([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleRevealCoupon = async (deal: PartnerDeal) => {
    try {
      const res = await redeemStoreReward(deal.id);
      const data = res.data?.data || res.data;
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (_e) {}
      setSelectedDeal(deal);
      setCouponCode(data?.couponCode || data?.code || null);
    } catch (err: any) {
      Toast.show({
        type: 'error',
        text1: 'Cannot Redeem Yet',
        text2: err?.response?.data?.error?.message || 'Earn more XP to unlock this perk.',
      });
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => safeGoBack('/rewards')}>
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Swadeshi Brand Partners</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroBanner}>
          <Text style={styles.heroTag}>MAKE IN INDIA WELLNESS</Text>
          <Text style={styles.heroTitle}>Exclusive Brand Perks</Text>
          <Text style={styles.heroSub}>
            Redeem your recovery and step XP for real-world discounts from India's most trusted fitness and nutrition brands.
          </Text>
        </View>

        {/* Partners Grid */}
        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginVertical: 40 }} />
        ) : deals.length === 0 ? (
          <EmptyState
            title="No Partner Deals Loaded"
            description="Check your connection or open the main Rewards Store."
          />
        ) : (
        <View style={styles.dealsList}>
          {deals.map((deal) => (
            <Card key={deal.id} style={styles.dealCard}>
              <View style={styles.dealHeader}>
                <View style={[styles.dealIconBox, { backgroundColor: COLORS.primaryGlow }]}>
                  <FontAwesome5 name={deal.icon as any} size={22} color={COLORS.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.dealName}>{deal.name}</Text>
                  <Text style={styles.dealCategory}>{deal.category}</Text>
                </View>
                <Badge text={deal.discount} variant="success" size="sm" />
              </View>

              <Text style={styles.dealDesc}>{deal.description}</Text>

              <View style={styles.dealFooter}>
                <View style={styles.xpBox}>
                  <FontAwesome5 name="coins" size={12} color={COLORS.accent} />
                  <Text style={styles.xpText}>{deal.minXP} XP Required</Text>
                </View>

                <TouchableOpacity
                  style={styles.claimBtn}
                  onPress={() => handleRevealCoupon(deal)}
                >
                  <Text style={styles.claimBtnText}>Redeem Coupon</Text>
                </TouchableOpacity>
              </View>
            </Card>
          ))}
        </View>
        )}
      </ScrollView>

      {/* Coupon Revealed Modal */}
      <Modal visible={!!couponCode} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <Card accent="primary" style={styles.modalCard}>
            <Text style={{ fontSize: 50, marginBottom: 8 }}>🛍️</Text>
            <Text style={styles.modalHeading}>Voucher Code Generated</Text>
            <Text style={styles.modalSub}>
              Apply this promo code on {selectedDeal?.name}'s checkout screen.
            </Text>

            <View style={styles.codeBox}>
              <Text style={styles.codeText}>{couponCode}</Text>
            </View>

            <Button
              title="Done"
              onPress={() => setCouponCode(null)}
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
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    paddingBottom: 60,
  },
  heroBanner: {
    marginBottom: SPACING.lg,
  },
  heroTag: {
    ...TYPOGRAPHY.label,
    color: COLORS.primary,
    letterSpacing: 1.2,
  },
  heroTitle: {
    ...TYPOGRAPHY.heading2,
    color: COLORS.textPrimary,
    marginVertical: 2,
  },
  heroSub: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  dealsList: {
    gap: SPACING.md,
  },
  dealCard: {
    padding: SPACING.md,
  },
  dealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginBottom: SPACING.xs,
  },
  dealIconBox: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dealName: {
    ...TYPOGRAPHY.heading3,
    fontSize: 15,
    color: COLORS.textPrimary,
  },
  dealCategory: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textMuted,
    fontSize: 11,
  },
  dealDesc: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    lineHeight: 18,
    marginVertical: SPACING.xs,
  },
  dealFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceBorder,
    paddingTop: SPACING.sm,
    marginTop: 4,
  },
  xpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  xpText: {
    color: COLORS.accent,
    fontWeight: '700',
    fontSize: 12,
  },
  claimBtn: {
    backgroundColor: COLORS.primaryGlow,
    borderWidth: 1,
    borderColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingVertical: 6,
    borderRadius: RADIUS.md,
  },
  claimBtnText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 12,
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
