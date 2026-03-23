import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Animated,
  Modal,
  StyleSheet,
  Dimensions,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors } from '../types';
import { HistoryEntry } from '../hooks/useReadingHistory';

const PANEL_WIDTH = Math.min(Math.round(Dimensions.get('window').width * 0.82), 340);

interface HistoryPanelProps {
  visible: boolean;
  history: HistoryEntry[];
  theme: ThemeColors;
  onClose: () => void;
  onNavigate: (url: string, scrollPercent?: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

function formatTime(ts: number): string {
  const diff = Date.now() - ts;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'только что';
  if (mins < 60) return `${mins} мин назад`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} ч назад`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'вчера';
  if (days < 7) return `${days} дн назад`;
  return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' });
}

export function HistoryPanel({
  visible,
  history,
  theme,
  onClose,
  onNavigate,
  onRemove,
  onClear,
}: HistoryPanelProps) {
  const slideX = useRef(new Animated.Value(-PANEL_WIDTH)).current;

  useEffect(() => {
    if (visible) {
      slideX.setValue(-PANEL_WIDTH);
      Animated.spring(slideX, {
        toValue: 0,
        tension: 80,
        friction: 12,
        useNativeDriver: true,
      }).start();
    }
  }, [visible, slideX]);

  const handleClear = () => {
    Alert.alert(
      'Очистить историю',
      'Удалить всю историю чтения?',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Очистить', style: 'destructive', onPress: onClear },
      ]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        {/* Sliding panel */}
        <Animated.View
          style={[
            styles.panel,
            { backgroundColor: theme.background, transform: [{ translateX: slideX }] },
          ]}
        >
          <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
            {/* Header */}
            <View
              style={[
                styles.header,
                { borderBottomColor: theme.border, backgroundColor: theme.toolbarBg },
              ]}
            >
              <View style={styles.headerLeft}>
                <Ionicons name="time-outline" size={18} color={theme.accent} />
                <Text style={[styles.headerTitle, { color: theme.text }]}>История чтения</Text>
              </View>
              <TouchableOpacity
                onPress={onClose}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={22} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            {history.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons name="book-outline" size={44} color={theme.textMuted} />
                <Text style={[styles.emptyTitle, { color: theme.textMuted }]}>История пуста</Text>
                <Text style={[styles.emptySubtext, { color: theme.textMuted }]}>
                  Прочитанные главы появятся здесь
                </Text>
              </View>
            ) : (
              <FlatList
                data={history}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.item, { borderBottomColor: theme.border }]}
                    onPress={() => {
                      onNavigate(item.url, item.scrollPercent);
                      onClose();
                    }}
                    activeOpacity={0.7}
                  >
                    <View style={styles.itemContent}>
                      <Text style={[styles.workTitle, { color: theme.text }]} numberOfLines={2}>
                        {item.workTitle || 'Без названия'}
                      </Text>
                      {!!item.chapterTitle && (
                        <Text
                          style={[styles.chapterTitle, { color: theme.accent }]}
                          numberOfLines={1}
                        >
                          {item.chapterTitle}
                        </Text>
                      )}
                      <View style={styles.itemMeta}>
                        {!!item.author && (
                          <Text
                            style={[styles.author, { color: theme.textMuted }]}
                            numberOfLines={1}
                          >
                            {item.author}
                          </Text>
                        )}
                        <Text style={[styles.time, { color: theme.textMuted }]}>
                          {formatTime(item.visitedAt)}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={styles.removeBtn}
                      onPress={() => onRemove(item.id)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                      <Ionicons name="close-circle-outline" size={18} color={theme.textMuted} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                )}
                ListFooterComponent={
                  <TouchableOpacity style={styles.clearBtn} onPress={handleClear}>
                    <Ionicons name="trash-outline" size={14} color={theme.errorRed} />
                    <Text style={[styles.clearBtnText, { color: theme.errorRed }]}>
                      Очистить историю
                    </Text>
                  </TouchableOpacity>
                }
              />
            )}
          </SafeAreaView>
        </Animated.View>

        {/* Tap outside to close */}
        <TouchableOpacity style={styles.backdropTap} activeOpacity={1} onPress={onClose} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  panel: {
    width: PANEL_WIDTH,
    flex: 0,
  },
  backdropTap: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 32,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 8,
  },
  emptySubtext: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  list: {
    paddingBottom: 24,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  itemContent: {
    flex: 1,
    marginRight: 8,
    gap: 2,
  },
  workTitle: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  chapterTitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  itemMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 3,
  },
  author: {
    fontSize: 11,
    flex: 1,
  },
  time: {
    fontSize: 11,
    marginLeft: 4,
  },
  removeBtn: {
    padding: 2,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    margin: 16,
    padding: 12,
    borderRadius: 8,
  },
  clearBtnText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
