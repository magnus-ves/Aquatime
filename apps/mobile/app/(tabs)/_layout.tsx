import { Tabs } from 'expo-router';
import { Text, type ColorValue } from 'react-native';
import { C } from '@/lib/theme';

const icon = (glyph: string) => ({ color }: { color: ColorValue }) => <Text style={{ color, fontSize: 18 }}>{glyph}</Text>;

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: C.red, headerTitleStyle: { fontWeight: '800' } }}>
      <Tabs.Screen name="index" options={{ title: 'Live', tabBarIcon: icon('◉') }} />
      <Tabs.Screen name="rangering" options={{ title: 'Rangering', tabBarIcon: icon('≡') }} />
      <Tabs.Screen name="feed" options={{ title: 'Feed', tabBarIcon: icon('▤') }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil', tabBarIcon: icon('●') }} />
    </Tabs>
  );
}
