import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/lib/auth';
import { C } from '@/lib/theme';

export default function Root() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerTintColor: C.red, headerBackTitle: 'Tilbake' }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="stevne/[id]" options={{ title: 'Stevne' }} />
          <Stack.Screen name="marshal/[id]" options={{ title: 'Marshal' }} />
          <Stack.Screen name="ny-post" options={{ title: 'Nytt innlegg', presentation: 'modal' }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
