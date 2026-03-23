import React from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors } from '../types';
import { Quote } from '../hooks/useQuotes';

interface QuotesScreenProps {
  onClose: () => void;
  quotes: Quote[];
  theme: ThemeColors;
  onNavigate: (url: string, scrollPercent: number) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function QuotesScreen({
  onClose,
  quotes,
  theme,
  onNavigate,
  onRemove,
  onClear,
}: QuotesScreenProps) {
  const styles = makeStyles(theme);

  const handleClear = () => {
    Alert.alert(
      'Очистить цитаты',
      'Удалить все сохранённые цитаты?',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Очистить', style: 'destructive', onPress: onClear },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Цитаты</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <Ionicons name="close" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      {quotes.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="chatbubble-outline" size={52} color={theme.textMuted} />
          <Text style={styles.emptyTitle}>Нет сохранённых цитат</Text>
          <Text style={styles.emptyText}>
            Выделите текст при чтении и нажмите 🔖 чтобы сохранить цитату
          </Text>
        </View>
      ) : (
        <FlatList
          data={quotes}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <View style={styles.card}>
              {/* Quote text */}
              <View style={styles.quoteBlock}>
                <Text style={styles.quoteText} numberOfLines={4}>
                  {item.originalText}
                </Text>
                {item.translatedText && (
                  <Text style={styles.translatedText} numberOfLines={3}>
                    {item.translatedText}
                  </Text>
                )}
              </View>

              {/* Meta */}
              <View style={styles.meta}>
                <View style={styles.metaLeft}>
                  <Text style={styles.workTitle} numberOfLines={1}>
                    {item.workTitle || 'Без названия'}
                  </Text>
                  {!!item.chapterTitle && (
                    <Text style={styles.chapterTitle} numberOfLines={1}>
                      {item.chapterTitle}
                    </Text>
                  )}
                  <Text style={styles.date}>{formatDate(item.savedAt)}</Text>
                </View>

                <View style={styles.actions}>
                  {/* Navigate to source */}
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: theme.buttonBg }]}
                    onPress={() => onNavigate(item.url, item.scrollPercent)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Ionicons name="arrow-forward-outline" size={16} color={theme.accent} />
                  </TouchableOpacity>

                  {/* Delete */}
                  <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: theme.buttonBg }]}
                    onPress={() => onRemove(item.id)}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  >
                    <Ionicons name="trash-outline" size={16} color={theme.errorRed} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )}
          ListFooterComponent={
            quotes.length > 0 ? (
              <TouchableOpacity style={styles.clearBtn} onPress={handleClear}>
                <Ionicons name="trash-outline" size={14} color={theme.errorRed} />
                <Text style={[styles.clearBtnText, { color: theme.errorRed }]}>
                  Очистить все цитаты
                </Text>
              </TouchableOpacity>
            ) : null
          }
        />
      )}
    </SafeAreaView>
  );
}

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.background },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
      backgroundColor: theme.toolbarBg,
    },
    headerTitle: { fontSize: 18, fontWeight: '700', color: theme.text },
    closeBtn: {
      width: 32, height: 32, borderRadius: 16,
      backgroundColor: theme.buttonBg,
      alignItems: 'center', justifyContent: 'center',
    },
    empty: {
      flex: 1, alignItems: 'center', justifyContent: 'center',
      padding: 40, gap: 12,
    },
    emptyTitle: { fontSize: 18, fontWeight: '700', color: theme.text },
    emptyText: {
      fontSize: 14, color: theme.textMuted,
      textAlign: 'center', lineHeight: 20,
    },
    list: { padding: 16, gap: 12 },
    card: {
      backgroundColor: theme.surface,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
      overflow: 'hidden',
    },
    quoteBlock: {
      padding: 16,
      borderLeftWidth: 3,
      borderLeftColor: theme.accent,
      gap: 8,
    },
    quoteText: {
      fontSize: 15,
      color: theme.text,
      lineHeight: 22,
      fontStyle: 'italic',
    },
    translatedText: {
      fontSize: 13,
      color: theme.textSecondary,
      lineHeight: 19,
      paddingTop: 6,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.border,
    },
    meta: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
      backgroundColor: theme.surfaceElevated,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.border,
    },
    metaLeft: { flex: 1, gap: 1, marginRight: 12 },
    workTitle: { fontSize: 12, fontWeight: '600', color: theme.textSecondary },
    chapterTitle: { fontSize: 11, color: theme.accent },
    date: { fontSize: 11, color: theme.textMuted, marginTop: 2 },
    actions: { flexDirection: 'row', gap: 8 },
    actionBtn: {
      width: 32, height: 32, borderRadius: 8,
      alignItems: 'center', justifyContent: 'center',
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
    clearBtnText: { fontSize: 13, fontWeight: '600' },
  });
}
