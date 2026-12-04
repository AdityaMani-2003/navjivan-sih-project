import { router } from 'expo-router';

let lastNavTime = 0;

/**
 * Safely navigates back if there is an active stack screen to pop;
 * otherwise navigates cleanly to the specified fallback route (defaulting to '/(tabs)').
 * Includes a debounce guard to prevent multi-click race conditions and unhandled GO_BACK warnings on web.
 */
export function safeGoBack(fallbackRoute: string = '/(tabs)'): void {
  const now = Date.now();
  if (now - lastNavTime < 400) {
    return; // Debounce rapid back-button presses
  }
  lastNavTime = now;

  try {
    const hasStackToPop = typeof router.canDismiss === 'function' ? router.canDismiss() : false;
    const canBack = typeof router.canGoBack === 'function' ? router.canGoBack() : false;

    if (hasStackToPop && canBack) {
      router.back();
    } else {
      router.replace(fallbackRoute as any);
    }
  } catch (_e) {
    try {
      router.replace(fallbackRoute as any);
    } catch (_err) {}
  }
}

