// src/app/_layout.tsx
import React, { useEffect } from 'react';
import { Href, Stack, useRouter } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LuxuryModalProvider, useLuxuryModal } from '../components/LuxuryModal';
import { registerAuthSessionCallbacks } from '../services/axiosClient';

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

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LuxuryModalProvider>
        <AuthInterceptorBridge>
          <Stack
            screenOptions={{
              headerShown: false,
              animation: 'fade',
            }}
          >
            <Stack.Screen name="index" />
            <Stack.Screen name="advisor/dashboard" />
            <Stack.Screen name="technician/dashboard" />
            <Stack.Screen name="sales/dashboard" />
          </Stack>
        </AuthInterceptorBridge>
      </LuxuryModalProvider>
    </SafeAreaProvider>
  );
}