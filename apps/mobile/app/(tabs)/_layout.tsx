import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { GlassTabBar } from '../../src/components/GlassTabBar';
import { useTranslation } from '../../src/hooks/useTranslation';
import { useThemeColors } from '../../src/theme/ThemeProvider';

export default function TabsLayout() {
  const colors = useThemeColors();
  const { t } = useTranslation();

  const iconColor = (color: unknown, focused: boolean): string =>
    typeof color === 'string' ? color : focused ? colors.accent : colors.textSecondary;

  return (
    <Tabs
      tabBar={(props) => <GlassTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabHome'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'home' : 'home-outline'}
              size={20}
              color={iconColor(color, focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="plan"
        options={{
          title: t('tabPlan'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'map' : 'map-outline'}
              size={20}
              color={iconColor(color, focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="journey"
        options={{
          title: t('tabJourney'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'subway' : 'subway-outline'}
              size={20}
              color={iconColor(color, focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="tickets"
        options={{
          title: t('tabTickets'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'ticket' : 'ticket-outline'}
              size={20}
              color={iconColor(color, focused)}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="safety"
        options={{
          title: t('tabMore'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? 'person' : 'person-outline'}
              size={20}
              color={iconColor(color, focused)}
            />
          ),
        }}
      />
    </Tabs>
  );
}
