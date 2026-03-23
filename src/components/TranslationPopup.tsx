import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Easing,
  ScrollView,
  ActivityIndicator,
  Platform,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { TranslationResult, ThemeColors } from '../types';

// ─── Props ────────────────────────────────────────────────────────────────────

interface TranslationPopupProps {
  visible: boolean;
  isLoading: boolean;
  translation: TranslationResult | null;
  error: string | null;
  theme: ThemeColors;
  onClose: () => void;
  onTranslateAgain?: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function TranslationPopup({
  visible,
  isLoading,
  translation,
  error,
  theme,
  onClose,
  onTranslateAgain,
}: TranslationPopupProps) {
  const translateY = useRef(new Animated.Value(300)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const [copied, setCopied] = React.useState(false);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 0,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 280,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: 300,
          duration: 250,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [visible, translateY, opacity]);

  const handleCopy = async () => {
    if (!translation?.translatedText) return;
    await Clipboard.setStringAsync(translation.translatedText);
    if (Platform.OS !== 'web') {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const styles = makeStyles(theme);

  if (!visible) return null;

  return (
    <>
      {/* Backdrop */}
      <Animated.View
        style={[styles.backdrop, { opacity, pointerEvents: visible ? 'auto' : 'none' }]}
      >
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} activeOpacity={1} />
      </Animated.View>

      {/* Popup Panel */}
      <Animated.View
        style={[
          styles.container,
          { transform: [{ translateY }], opacity, pointerEvents: visible ? 'auto' : 'none' },
        ]}
      >
        {/* Handle */}
        <View style={styles.handle} />

        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Ionicons name="language" size={18} color={theme.accent} />
            <Text style={styles.headerTitle}>Translation</Text>
            {translation && (
              <View style={styles.langBadge}>
                <Text style={styles.langBadgeText}>
                  {translation.fromLang.toUpperCase()} → {translation.toLang.toUpperCase()}
                </Text>
              </View>
            )}
          </View>
          <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Ionicons name="close" size={20} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {/* Content */}
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentInner}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {isLoading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={theme.accent} />
              <Text style={styles.loadingText}>Translating...</Text>
            </View>
          ) : error ? (
            <View style={styles.errorContainer}>
              <Ionicons name="warning-outline" size={32} color={theme.errorRed} />
              <Text style={styles.errorText}>{error}</Text>
              {onTranslateAgain && (
                <TouchableOpacity style={styles.retryBtn} onPress={onTranslateAgain}>
                  <Text style={styles.retryBtnText}>Try Again</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : translation ? (
            <>
              {/* Original */}
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>Original</Text>
                <Text style={styles.originalText} selectable>
                  {translation.originalText}
                </Text>
              </View>

              {/* Divider */}
              <View style={styles.divider} />

              {/* Translated */}
              <View style={styles.section}>
                <Text style={[styles.sectionLabel, { color: theme.accent }]}>
                  Translated
                </Text>
                <Text style={styles.translatedText} selectable>
                  {translation.translatedText}
                </Text>
              </View>
            </>
          ) : null}
        </ScrollView>

        {/* Actions */}
        {!isLoading && translation && !error && (
          <View style={styles.actions}>
            <TouchableOpacity style={styles.copyBtn} onPress={handleCopy} activeOpacity={0.75}>
              <Ionicons
                name={copied ? 'checkmark-circle' : 'copy-outline'}
                size={17}
                color={copied ? theme.successGreen : theme.accent}
              />
              <Text style={[styles.copyBtnText, copied && { color: theme.successGreen }]}>
                {copied ? 'Copied!' : 'Copy Translation'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </Animated.View>
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    backdrop: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: 'rgba(0,0,0,0.45)',
      zIndex: 100,
    },
    container: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: theme.popupBg,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      maxHeight: '75%',
      zIndex: 101,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.3,
      shadowRadius: 16,
      elevation: 24,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: theme.border,
      alignSelf: 'center',
      marginTop: 10,
      marginBottom: 4,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
    },
    headerLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      flex: 1,
    },
    headerTitle: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.text,
      letterSpacing: 0.2,
    },
    langBadge: {
      backgroundColor: theme.buttonBg,
      borderRadius: 10,
      paddingHorizontal: 8,
      paddingVertical: 2,
    },
    langBadgeText: {
      fontSize: 11,
      color: theme.textMuted,
      fontWeight: '500',
      letterSpacing: 0.5,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.buttonBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      flexShrink: 1,
    },
    contentInner: {
      padding: 20,
      paddingBottom: 4,
    },
    section: {
      marginBottom: 8,
    },
    sectionLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.textMuted,
      textTransform: 'uppercase',
      letterSpacing: 0.8,
      marginBottom: 8,
    },
    originalText: {
      fontSize: 15,
      color: theme.textSecondary,
      lineHeight: 22,
      fontStyle: 'italic',
    },
    translatedText: {
      fontSize: 16,
      color: theme.text,
      lineHeight: 24,
      fontWeight: '400',
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.border,
      marginVertical: 16,
    },
    loadingContainer: {
      alignItems: 'center',
      paddingVertical: 32,
      gap: 12,
    },
    loadingText: {
      fontSize: 14,
      color: theme.textMuted,
    },
    errorContainer: {
      alignItems: 'center',
      paddingVertical: 24,
      gap: 12,
    },
    errorText: {
      fontSize: 14,
      color: theme.errorRed,
      textAlign: 'center',
      lineHeight: 20,
    },
    retryBtn: {
      backgroundColor: theme.buttonBg,
      borderRadius: 8,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    retryBtnText: {
      color: theme.accent,
      fontWeight: '600',
      fontSize: 14,
    },
    actions: {
      padding: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.border,
    },
    copyBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.buttonBg,
      borderRadius: 12,
      paddingVertical: 12,
      gap: 8,
    },
    copyBtnText: {
      fontSize: 15,
      fontWeight: '600',
      color: theme.accent,
    },
  });
}
