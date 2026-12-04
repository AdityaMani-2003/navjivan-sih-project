import { useState, useEffect, useCallback } from "react";
import { Platform } from "react-native";
import { Pedometer } from "expo-sensors";
import { syncStepCount } from "../services/api";

export interface PedometerState {
  isAvailable: boolean;
  currentStepCount: number;
  pastStepCount: number;
  isTracking: boolean;
  syncing: boolean;
  error: string | null;
}

export function usePedometer() {
  const [isAvailable, setIsAvailable] = useState<boolean>(false);
  const [currentStepCount, setCurrentStepCount] = useState<number>(0);
  const [pastStepCount, setPastStepCount] = useState<number>(0);
  const [isTracking, setIsTracking] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize pedometer permissions and availability
  useEffect(() => {
    let subscription: Pedometer.Subscription | null = null;

    const setupPedometer = async () => {
      try {
        if (Platform.OS === "web") {
          setIsAvailable(false);
          return;
        }

        const available = await Pedometer.isAvailableAsync();
        setIsAvailable(available);

        if (available) {
          const perm = await Pedometer.requestPermissionsAsync();
          if (perm.granted) {
            // Watch live step count deltas
            subscription = Pedometer.watchStepCount((result) => {
              setCurrentStepCount(result.steps);
            });
            setIsTracking(true);

            // Fetch today's accumulated steps
            const startOfDay = new Date();
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date();

            try {
              const historical = await Pedometer.getStepCountAsync(startOfDay, endOfDay);
              if (historical) {
                setPastStepCount(historical.steps);
              }
            } catch (_histErr) {
              // Some Android OEM sensors don't support historical range queries
            }
          } else {
            setError("Step counting permission was denied");
          }
        }
      } catch (err: any) {
        setIsAvailable(false);
        setError(err.message || "Failed to initialize pedometer");
      }
    };

    setupPedometer();

    return () => {
      if (subscription) {
        subscription.remove();
      }
    };
  }, []);

  // Sync delta steps with server backend
  const syncSteps = useCallback(
    async (stepsToSync: number, route?: string) => {
      if (stepsToSync <= 0) return null;
      setSyncing(true);
      setError(null);
      try {
        const distanceKm = Number((stepsToSync * 0.0008).toFixed(3));
        const caloriesBurned = Math.round(stepsToSync * 0.04);
        const res = await syncStepCount(stepsToSync, distanceKm, caloriesBurned);
        return res.data;
      } catch (err: any) {
        const msg = err.response?.data?.error?.message || err.message || "Failed to sync steps";
        setError(msg);
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    []
  );

  return {
    isAvailable,
    currentStepCount,
    pastStepCount,
    totalToday: pastStepCount + currentStepCount,
    isTracking,
    syncing,
    error,
    syncSteps,
  };
}
