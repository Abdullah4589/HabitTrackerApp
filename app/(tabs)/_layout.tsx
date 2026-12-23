import React from 'react';
import { Tabs } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { Radii, Shadows } from '../../src/theme';
import { useTheme } from '../../src/useTheme';
import {
  FocusIcon,
  InsightsIcon,
  ProfileIcon,
  QuestsIcon,
  TodayIcon,
} from '../../src/components/Icons';

function TabIconWrap({
  focused,
  accentSoft,
  children,
}: {
  focused: boolean;
  accentSoft: string;
  children: React.ReactNode;
}) {
  return (
    <View
      style={[
        styles.iconPill,
        focused && { backgroundColor: accentSoft },
      ]}
    >
      {children}
    </View>
  );
}

export default function TabLayout() {
  const { colors } = useTheme();
  const activeColor = colors.accent;
  const inactiveColor = colors.textMuted;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarLabelStyle: styles.label,
        tabBarItemStyle: styles.tabItem,
        tabBarStyle: [
          styles.tabBar,
          {
            backgroundColor: colors.dockBg,
            borderTopColor: colors.border,
          },
        ],
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused} accentSoft={colors.accentSoft}>
              <TodayIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.2 : 1.75} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="focus"
        options={{
          title: 'Focus',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused} accentSoft={colors.accentSoft}>
              <FocusIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.2 : 1.75} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Insights',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused} accentSoft={colors.accentSoft}>
              <InsightsIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.2 : 1.75} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="challenges"
        options={{
          title: 'Quests',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused} accentSoft={colors.accentSoft}>
              <QuestsIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.2 : 1.75} />
            </TabIconWrap>
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'You',
          tabBarIcon: ({ focused }) => (
            <TabIconWrap focused={focused} accentSoft={colors.accentSoft}>
              <ProfileIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.2 : 1.75} />
            </TabIconWrap>
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    height: Platform.OS === 'ios' ? 82 : 66,
    borderTopWidth: 1,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: Platform.OS === 'ios' ? 22 : 8,
    ...Shadows.dock,
  },
  tabItem: {
    paddingVertical: 2,
  },
  iconPill: {
    width: 44,
    height: 28,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.1,
    marginTop: 2,
  },
});
