import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Animated,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ThemeColors, ThemeMode, FontSize, LineSpacing } from '../types';

// ─── Props ────────────────────────────────────────────────────────────────────

interface ReaderToolbarProps {
  theme: ThemeColors;
  themeMode: ThemeMode;
  fontSize: FontSize;
  lineSpacing: LineSpacing;
  isPageTranslated: boolean;
  isPageTranslating: boolean;
  translationProgress: number;
  canGoBack: boolean;
  canGoForward: boolean;
  onThemeCycle: () => void;
  onFontIncrease: () => void;
  onFontDecrease: () => void;
  onLineSpacingCycle: () => void;
  onTranslatePage: () => void;
  onRestorePage: () => void;
  onGoBack: () => void;
  onGoForward: () => void;
  onOpenSettings: () => void;
}

// ─── Theme Icon Map ───────────────────────────────────────────────────────────

const THEME_ICONS: Record<ThemeMode, keyof typeof Ionicons.glyphMap> = {
  dark: 'moon',
  light: 'sunny',
  sepia: 'book',
};

const THEME_LABELS: Record<ThemeMode, string> = {
  dark: 'Dark',
  light: 'Light',
  sepia: 'Sepia',
};

const FONT_SIZE_LABELS: Record<FontSize, string> = {
  small: 'S',
  medium: 'M',
  large: 'L',
  xl: 'XL',
};

const LINE_SPACING_ICONS: Record<LineSpacing, keyof typeof Ionicons.glyphMap> = {
  compact: 'reorder-two',
  normal: 'reorder-three',
  relaxed: 'reorder-four',
  loose: 'menu',
};

const LINE_SPACING_ORDER: LineSpacing[] = ['compact', 'normal', 'relaxed', 'loose'];

// ─── Component ────────────────────────────────────────────────────────────────

export function ReaderToolbar({
  theme,
  themeMode,
  fontSize,
  lineSpacing,
  isPageTranslated,
  isPageTranslating,
  translationProgress,
  canGoBack,
  canGoForward,
  onThemeCycle,
  onFontIncrease,
  onFontDecrease,
  onLineSpacingCycle,
  onTranslatePage,
  onRestorePage,
  onGoBack,
  onGoForward,
  onOpenSettings,
}: ReaderToolbarProps) {
  const styles = makeStyles(theme);

  const nextLineSpacing =
    LINE_SPACING_ORDER[
      (LINE_SPACING_ORDER.indexOf(lineSpacing) + 1) % LINE_SPACING_ORDER.length
    ];

  const canIncreaseFont = fontSize !== 'xl';
  const canDecreaseFont = fontSize !== 'small';

  return (
    <View style={styles.wrapper}>
      {/* Progress bar while translating */}
      {isPageTranslating && (
        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              { width: `${translationProgress}%` as `${number}%` },
            ]}
          />
        </View>
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.toolbar}
        bounces={false}
      >
        {/* ── Nav buttons ── */}
        <ToolbarButton icon="chevron-back" label="Back" disabled={!canGoBack} theme={theme} onPress={onGoBack} styles={styles} />
        <ToolbarButton icon="chevron-forward" label="Fwd" disabled={!canGoForward} theme={theme} onPress={onGoForward} styles={styles} />

        <View style={styles.divider} />

        {/* ── Theme ── */}
        <ToolbarButton icon={THEME_ICONS[themeMode]} label={THEME_LABELS[themeMode]} theme={theme} onPress={onThemeCycle} styles={styles} accent />

        <View style={styles.divider} />

        {/* ── Font size ── */}
        <ToolbarButton icon="remove" label="" disabled={!canDecreaseFont} theme={theme} onPress={onFontDecrease} styles={styles} />
        <View style={styles.fontSizeBadge}>
          <Text style={styles.fontSizeBadgeText}>{FONT_SIZE_LABELS[fontSize]}</Text>
        </View>
        <ToolbarButton icon="add" label="" disabled={!canIncreaseFont} theme={theme} onPress={onFontIncrease} styles={styles} />

        <View style={styles.divider} />

        {/* ── Line spacing ── */}
        <ToolbarButton icon={LINE_SPACING_ICONS[nextLineSpacing]} label="Spacing" theme={theme} onPress={onLineSpacingCycle} styles={styles} />

        <View style={styles.divider} />

        {/* ── Translate page ── */}
        {isPageTranslating ? (
          <View style={styles.btn}>
            <ActivityIndicator size="small" color={theme.accent} />
            <Text style={styles.btnLabel}>{translationProgress}%</Text>
          </View>
        ) : (
          <ToolbarButton
            icon={isPageTranslated ? 'sync' : 'language'}
            label={isPageTranslated ? 'Restore' : 'Translate'}
            theme={theme}
            accent={isPageTranslated}
            onPress={isPageTranslated ? onRestorePage : onTranslatePage}
            styles={styles}
          />
        )}

        <View style={styles.divider} />

        {/* ── Settings ── */}
        <ToolbarButton icon="settings-outline" label="Settings" theme={theme} onPress={onOpenSettings} styles={styles} />
      </ScrollView>
    </View>
  );
}

// ─── Sub-component: ToolbarButton ─────────────────────────────────────────────

interface ToolbarButtonProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  disabled?: boolean;
  accent?: boolean;
  theme: ThemeColors;
  onPress: () => void;
  styles: ReturnType<typeof makeStyles>;
}

function ToolbarButton({
  icon,
  label,
  disabled,
  accent,
  theme,
  onPress,
  styles,
}: ToolbarButtonProps) {
  const iconColor = disabled
    ? theme.textMuted
    : accent
    ? theme.accent
    : theme.textSecondary;

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.65}
      style={styles.btn}
    >
      <Ionicons name={icon} size={20} color={iconColor} />
      {label ? (
        <Text
          style={[
            styles.btnLabel,
            { color: iconColor },
            accent && styles.btnLabelAccent,
          ]}
        >
          {label}
        </Text>
      ) : null}
    </TouchableOpacity>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    wrapper: {
      backgroundColor: theme.toolbarBg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.border,
      ...Platform.select({
        ios: {
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.15,
          shadowRadius: 8,
        },
        android: {
          elevation: 8,
        },
      }),
    },
    progressTrack: {
      height: 2,
      backgroundColor: theme.border,
      overflow: 'hidden',
    },
    progressFill: {
      height: 2,
      backgroundColor: theme.accent,
    },
    toolbar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      paddingHorizontal: 8,
      paddingVertical: 8,
      paddingBottom: Platform.OS === 'ios' ? 20 : 8,
    },
    group: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
    },
    btn: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 8,
      paddingVertical: 4,
      minWidth: 36,
      gap: 2,
    },
    btnLabel: {
      fontSize: 10,
      fontWeight: '500',
      color: theme.textSecondary,
      letterSpacing: 0.3,
    },
    btnLabelAccent: {
      color: theme.accent,
      fontWeight: '600',
    },
    divider: {
      width: StyleSheet.hairlineWidth,
      height: 28,
      backgroundColor: theme.border,
    },
    fontSizeBadge: {
      width: 26,
      height: 26,
      borderRadius: 6,
      backgroundColor: theme.buttonBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fontSizeBadgeText: {
      fontSize: 11,
      fontWeight: '700',
      color: theme.text,
      letterSpacing: 0.5,
    },
  });
}
