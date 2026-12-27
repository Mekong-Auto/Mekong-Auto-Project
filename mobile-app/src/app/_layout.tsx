// src/app/_layout.tsx
import React, { useEffect } from 'react';
import { Href, Stack, useRouter } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { Manrope_800ExtraBold } from '@expo-google-fonts/manrope/800ExtraBold';
import { LiquidToastProvider } from '../components/LiquidToast';
import { LuxuryModalProvider, useLuxuryModal } from '../components/LuxuryModal';
import { NetworkStatusBanner } from '../components/NetworkStatusBanner';
import { ThemeTransitionStage } from '../components/ThemeTransitionStage';
import { registerAuthSessionCallbacks } from '../services/axiosClient';
import { useActiveRoleTheme } from '../theme/RoleThemeContext';
import { AUTOMOTIVE, FONTS } from '../theme/tokens';

if (Platform.OS !== 'web') {
  void SplashScreen.preventAutoHideAsync().catch(() => {});
}

const manrope = {
  [FONTS.regular]: Manrope_400Regular,
  [FONTS.medium]: Manrope_500Medium,
  [FONTS.semibold]: Manrope_600SemiBold,
  [FONTS.bold]: Manrope_700Bold,
  [FONTS.extraBold]: Manrope_800ExtraBold,
};

function AuthInterceptorBridge({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { showModal } = useLuxuryModal();

  useEffect(() => {
    registerAuthSessionCallbacks({
      onUnauthorized: (message: string) => {
        showModal({
          type: 'error',
          title: 'Phiên đăng nhập hết hạn',
          message,
          dismissable: false,
          actions: [
            {
              label: 'Đăng nhập lại',
              variant: 'primary',
              onPress: () => router.replace('/' as Href),
            },
          ],
        });
      },
    });
    return () => registerAuthSessionCallbacks(null);
  }, [router, showModal]);

  return <>{children}</>;
}

function ThemedRootApp() {
  const activeTheme = useActiveRoleTheme();
  const reducedMotion = useReducedMotion();

  return (
    <ThemeTransitionStage>
      <StatusBar style={activeTheme.statusBarStyle} />
      <LiquidToastProvider>
        <LuxuryModalProvider>
          <AuthInterceptorBridge>
            <Stack
              screenOptions={{
                headerShown: false,
                animation: reducedMotion ? 'fade' : 'fade_from_bottom',
                contentStyle: { backgroundColor: activeTheme.canvas },
              }}
            >
              <Stack.Screen
                name="index"
                options={{
                  animation: 'fade',
                  contentStyle: { backgroundColor: AUTOMOTIVE.authBackground },
                }}
              />
              <Stack.Screen name="advisor/dashboard" />
              <Stack.Screen name="technician/dashboard" />
              <Stack.Screen name="sales/dashboard" />
            </Stack>
            <NetworkStatusBanner />
          </AuthInterceptorBridge>
        </LuxuryModalProvider>
      </LiquidToastProvider>
    </ThemeTransitionStage>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(manrope);

  useEffect(() => {
    if (Platform.OS !== 'web' && (fontsLoaded || fontError)) {
      void SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (Platform.OS !== 'web' && !fontsLoaded && !fontError) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemedRootApp />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
