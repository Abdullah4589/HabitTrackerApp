import React from 'react';
import { Tabs } from 'expo-router';
import { useTheme } from '../../src/useTheme';
import StretchyDock from '../../src/components/motion/StretchyDock';
import {
  FocusIcon,
  InsightsIcon,
  ProfileIcon,
  QuestsIcon,
  TodayIcon,
} from '../../src/components/Icons';

export default function TabLayout() {
  const { colors } = useTheme();
  const activeColor = colors.accent;
  const inactiveColor = colors.textMuted;

  return (
    <Tabs
      tabBar={props => <StretchyDock {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarIcon: ({ focused }) => (
            <TodayIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.25 : 1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="focus"
        options={{
          title: 'Focus',
          tabBarIcon: ({ focused }) => (
            <FocusIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.25 : 1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title: 'Insights',
          tabBarIcon: ({ focused }) => (
            <InsightsIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.25 : 1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="challenges"
        options={{
          title: 'Quests',
          tabBarIcon: ({ focused }) => (
            <QuestsIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.25 : 1.75} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'You',
          tabBarIcon: ({ focused }) => (
            <ProfileIcon size={19} color={focused ? activeColor : inactiveColor} strokeWidth={focused ? 2.25 : 1.75} />
          ),
        }}
      />
    </Tabs>
  );
}
