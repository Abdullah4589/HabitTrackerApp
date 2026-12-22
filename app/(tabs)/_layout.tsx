import { Tabs } from 'expo-router';
import { Text, View, StyleSheet } from 'react-native';
import { Colors, Radii, Shadows } from '../../src/theme';

function TabIcon({ emoji, focused, tint }: { emoji: string; focused: boolean; tint: string }) {
  return (
    <View style={[styles.iconWrap, focused && { backgroundColor: tint + '22' }]}>
      <Text style={[styles.icon, { opacity: focused ? 1 : 0.55 }]}>{emoji}</Text>
    </View>
  );
}

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: Colors.textPrimary,
        tabBarInactiveTintColor: Colors.textSubtle,
        tabBarLabelStyle: styles.label,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🌸" focused={focused} tint={Colors.accent} />,
        }}
      />
      <Tabs.Screen
        name="focus"
        options={{
          title: 'Focus',
          tabBarIcon: ({ focused }) => <TabIcon emoji="⏱" focused={focused} tint={Colors.purple} />,
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Insights',
          tabBarIcon: ({ focused }) => <TabIcon emoji="📊" focused={focused} tint={Colors.sky} />,
        }}
      />
      <Tabs.Screen
        name="challenges"
        options={{
          title: 'Quests',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🏆" focused={focused} tint={Colors.amber} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'You',
          tabBarIcon: ({ focused }) => <TabIcon emoji="😊" focused={focused} tint={Colors.mint} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: Colors.card,
    borderTopColor: Colors.border,
    borderTopWidth: 1,
    paddingTop: 6,
    paddingBottom: 6,
    height: 70,
    ...Shadows.card,
  },
  iconWrap: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  icon: {
    fontSize: 18,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 1,
  },
});
