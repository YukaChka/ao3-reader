import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors } from '../types';
import { Tab } from '../hooks/useTabs';

interface TabBarProps {
  tabs: Tab[];
  activeTabId: string;
  theme: ThemeColors;
  onSwitch: (id: string) => void;
  onClose: (id: string) => void;
  onAdd: () => void;
  onOpenHistory: () => void;
}

export function TabBar({ tabs, activeTabId, theme, onSwitch, onClose, onAdd, onOpenHistory }: TabBarProps) {
  const scrollRef = useRef<ScrollView>(null);
  const styles = makeStyles(theme);

  // Scroll to active tab when it changes
  useEffect(() => {
    const idx = tabs.findIndex((t) => t.id === activeTabId);
    if (idx >= 0) {
      scrollRef.current?.scrollTo({ x: idx * 120, animated: true });
    }
  }, [activeTabId, tabs]);

  return (
    <View style={styles.wrapper}>
      {/* History / hamburger button */}
      <TouchableOpacity style={styles.menuBtn} onPress={onOpenHistory} activeOpacity={0.7}>
        <Ionicons name="menu" size={20} color={theme.textSecondary} />
      </TouchableOpacity>

      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.tab, isActive && styles.tabActive]}
              onPress={() => onSwitch(tab.id)}
              activeOpacity={0.75}
            >
              <Text
                style={[styles.tabTitle, isActive && styles.tabTitleActive]}
                numberOfLines={1}
              >
                {tab.title || 'Загрузка...'}
              </Text>
              {tabs.length > 1 && (
                <TouchableOpacity
                  style={styles.closeBtn}
                  onPress={() => onClose(tab.id)}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Ionicons
                    name="close"
                    size={12}
                    color={isActive ? theme.text : theme.textMuted}
                  />
                </TouchableOpacity>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Add tab button */}
      <TouchableOpacity style={styles.addBtn} onPress={onAdd} activeOpacity={0.7}>
        <Ionicons name="add" size={20} color={theme.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrapper: {
      flexDirection: 'row',
      backgroundColor: theme.toolbarBg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
      height: 40,
    },
    scroll: {
      alignItems: 'center',
      paddingHorizontal: 4,
      gap: 4,
    },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      maxWidth: 140,
      minWidth: 80,
      backgroundColor: 'transparent',
    },
    tabActive: {
      backgroundColor: theme.surface,
    },
    tabTitle: {
      flex: 1,
      fontSize: 12,
      color: theme.textMuted,
      fontWeight: '500',
    },
    tabTitleActive: {
      color: theme.text,
      fontWeight: '600',
    },
    closeBtn: {
      width: 16,
      height: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addBtn: {
      width: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderLeftWidth: StyleSheet.hairlineWidth,
      borderLeftColor: theme.border,
    },
    menuBtn: {
      width: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRightWidth: StyleSheet.hairlineWidth,
      borderRightColor: theme.border,
    },
  });
}
