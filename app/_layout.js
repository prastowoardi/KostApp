import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as ScreenOrientation from 'expo-screen-orientation';
import * as SplashScreen from 'expo-splash-screen';
import { Stack, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Dimensions, Platform, StatusBar } from 'react-native';
import * as NavigationBar from 'expo-navigation-bar';
import 'react-native-reanimated';
import OtaUpdateManager from '../components/OtaUpdateManager';
import {
  requestNotificationPermissionsAsync,
  setupNotificationChannelAsync,
  syncPushTokenWithBackend,
} from '../helpers/notificationHelper';

SplashScreen.preventAutoHideAsync().catch(() => {});

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export const unstable_settings = {
  initialRouteName: 'index',
};

export default function Layout() {
  const router = useRouter();

  // Set system status bar & navigation bar to dark navy with light icons (Android)
  useEffect(() => {
    const setupSystemBars = async () => {
      StatusBar.setBarStyle('light-content');
      if (Platform.OS === 'android' && Number(Platform.Version) < 35) {
        // Legacy Android only; Android 15+ edge-to-edge ignores system bar background colors.
        StatusBar.setBackgroundColor('#0f172a');
        try {
          await NavigationBar.setVisibilityAsync('visible');
          await NavigationBar.setBackgroundColorAsync('#0f172a');
          await NavigationBar.setButtonStyleAsync('light');
        } catch {
          // Graceful fallback for non-supported devices/emulators.
        }
      } else if (Platform.OS === 'android') {
        try {
          await NavigationBar.setButtonStyleAsync('light');
        } catch {}
      }
    };

    setupSystemBars();

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setupSystemBars();
      }
    });

    return () => {
      appStateSub.remove();
    };
  }, []);

  // Handle dynamic screen orientation: allow landscape & portrait on tablets, lock phones to portrait
  useEffect(() => {
    if (Platform.OS === 'web') return;

    const setupOrientation = async () => {
      try {
        const { width, height } = Dimensions.get('window');
        const shortest = Math.min(width, height);
        const deviceType = await Device.getDeviceTypeAsync();
        const isTablet = deviceType === Device.DeviceType.TABLET || shortest >= 600;

        if (isTablet) {
          // Tablets can freely rotate between portrait and landscape
          await ScreenOrientation.unlockAsync();
        } else {
          // Phones stay locked to portrait for optimal handheld ergonomics
          await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP);
        }
      } catch (err) {
        console.log('Dynamic orientation error:', err?.message);
      }
    };

    setupOrientation();
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    setupNotificationChannelAsync();
    requestNotificationPermissionsAsync();
    syncPushTokenWithBackend();

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncPushTokenWithBackend();
      }
    });

    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data;
      if (!data) return;

      if (data.type === 'payment_verified' || data.type === 'payment_rejected') {
        const paymentId = data.id || data.uuid;
        if (paymentId) {
          router.push({
            pathname: '/tenant/payment/detail',
            params: { id: paymentId },
          });
        } else {
          router.push('/tenant/payment/history');
        }
      }

      if (data.type === 'complaint_update') {
        router.push('/tenant/complaint-history');
      }
    });

    const notificationListener = Notifications.addNotificationReceivedListener(() => {
      // Notification received in foreground
    });

    return () => {
      appStateSub.remove();
      subscription?.remove?.();
      notificationListener?.remove?.();
    };
  }, [router]);

  return (
    <>
      <StatusBar barStyle="light-content" translucent />
      <Stack
        screenOptions={{
          headerShown: false,
          autoHideHomeIndicator: false,
        }}
      >
        <Stack.Screen name="index" options={{ autoHideHomeIndicator: false }} />
        <Stack.Screen name="admin" options={{ gestureEnabled: false, autoHideHomeIndicator: false }} />
        <Stack.Screen name="tenant/dashboard" options={{ gestureEnabled: false, autoHideHomeIndicator: false }} />
      </Stack>
      <OtaUpdateManager />
    </>
  );
}
