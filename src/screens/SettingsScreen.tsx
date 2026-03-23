import React from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { UseReaderSettingsReturn } from '../hooks/useReaderSettings';
import {
  ThemeMode,
  FontFamily,
  ThemeColors,
} from '../types';
import { SOURCE_LANGUAGES, TARGET_LANGUAGES } from '../utils/translationApi';

// ─── Props ────────────────────────────────────────────────────────────────────

interface SettingsScreenProps {
  onClose: () => void;
  readerSettings: UseReaderSettingsReturn;
  onOpenSavedWorks: () => void;
  onOpenQuotes: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export function SettingsScreen({ onClose, readerSettings, onOpenSavedWorks, onOpenQuotes }: SettingsScreenProps) {
  const {
    settings,
    theme,
    setTheme,
    setFontFamily,
    setLineSpacing,
    setShowImages,
    setAutoTranslate,
    setTargetLanguage,
    setSourceLanguage,
    resetSettings,
  } = readerSettings;

  const [langExpanded, setLangExpanded] = React.useState(false);
  const [targetLangExpanded, setTargetLangExpanded] = React.useState(false);
  const styles = makeStyles(theme);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Reader Settings</Text>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="close" size={22} color={theme.textSecondary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Theme ── */}
        <SectionHeader label="Theme" icon="color-palette-outline" theme={theme} />
        <View style={styles.card}>
          <SegmentedControl
            options={[
              { value: 'dark', label: 'Dark', icon: 'moon' },
              { value: 'light', label: 'Light', icon: 'sunny' },
              { value: 'sepia', label: 'Sepia', icon: 'book' },
            ] as Array<{ value: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }>}
            selected={settings.theme}
            onSelect={(v) => setTheme(v as ThemeMode)}
            theme={theme}
          />
        </View>

        {/* ── Font Family ── */}
        <SectionHeader label="Font" icon="text-outline" theme={theme} />
        <View style={styles.card}>
          {(
            [
              { value: 'georgia', label: 'Georgia', preview: 'Aa' },
              { value: 'palatino', label: 'Palatino', preview: 'Aa' },
              { value: 'serif', label: 'Serif', preview: 'Aa' },
              { value: 'system', label: 'System', preview: 'Aa' },
            ] as Array<{ value: FontFamily; label: string; preview: string }>
          ).map((font, idx, arr) => (
            <TouchableOpacity
              key={font.value}
              style={[
                styles.listItem,
                idx < arr.length - 1 && styles.listItemBorder,
              ]}
              onPress={() => setFontFamily(font.value)}
              activeOpacity={0.65}
            >
              <View style={styles.listItemLeft}>
                <Text
                  style={[
                    styles.fontPreview,
                    font.value === 'georgia' && { fontFamily: 'Georgia' },
                    font.value === 'palatino' && {
                      fontFamily: Platform.OS === 'ios' ? 'Palatino' : 'serif',
                    },
                    font.value === 'serif' && { fontFamily: 'serif' },
                  ]}
                >
                  {font.preview}
                </Text>
                <Text style={styles.listItemLabel}>{font.label}</Text>
              </View>
              {settings.fontFamily === font.value && (
                <Ionicons name="checkmark" size={18} color={theme.accent} />
              )}
            </TouchableOpacity>
          ))}
        </View>

        {/* ── Display ── */}
        <SectionHeader label="Display" icon="eye-outline" theme={theme} />
        <View style={styles.card}>
          <ToggleRow
            label="Show Images"
            description="Display images embedded in stories"
            value={settings.showImages}
            onChange={setShowImages}
            theme={theme}
          />
        </View>

        {/* ── Translation ── */}
        <SectionHeader label="Translation" icon="language-outline" theme={theme} />
        <View style={styles.card}>
          <ToggleRow
            label="Auto Translate"
            description="Automatically translate pages on load"
            value={settings.autoTranslate}
            onChange={setAutoTranslate}
            theme={theme}
            borderBottom
          />

          <TouchableOpacity
            style={[styles.listItem, styles.listItemBorder]}
            onPress={() => setLangExpanded((v) => !v)}
            activeOpacity={0.65}
          >
            <View style={styles.listItemLeft}>
              <Ionicons name="language-outline" size={18} color={theme.textMuted} />
              <Text style={styles.listItemLabel}>Source Language</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 13, color: theme.accent, fontWeight: '500' }}>
                {SOURCE_LANGUAGES.find((l) => l.code === settings.sourceLanguage)?.name ?? 'Auto'}
              </Text>
              <Ionicons
                name={langExpanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={theme.textMuted}
              />
            </View>
          </TouchableOpacity>

          {langExpanded && SOURCE_LANGUAGES.map((lang, idx, arr) => (
            <TouchableOpacity
              key={lang.code}
              style={[
                styles.listItem,
                idx < arr.length - 1 && styles.listItemBorder,
              ]}
              onPress={() => {
                setSourceLanguage(lang.code);
                setLangExpanded(false);
              }}
              activeOpacity={0.65}
            >
              <Text style={styles.listItemLabel}>{lang.name}</Text>
              {settings.sourceLanguage === lang.code && (
                <Ionicons name="checkmark" size={18} color={theme.accent} />
              )}
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={[styles.listItem, langExpanded && styles.listItemBorder]}
            onPress={() => setTargetLangExpanded((v) => !v)}
            activeOpacity={0.65}
          >
            <View style={styles.listItemLeft}>
              <Ionicons name="language" size={18} color={theme.textMuted} />
              <Text style={styles.listItemLabel}>Target Language</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={{ fontSize: 13, color: theme.accent, fontWeight: '500' }}>
                {TARGET_LANGUAGES.find((l) => l.code === settings.targetLanguage)?.name ?? 'Russian'}
              </Text>
              <Ionicons
                name={targetLangExpanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={theme.textMuted}
              />
            </View>
          </TouchableOpacity>

          {targetLangExpanded && TARGET_LANGUAGES.map((lang, idx, arr) => (
            <TouchableOpacity
              key={lang.code}
              style={[
                styles.listItem,
                idx < arr.length - 1 && styles.listItemBorder,
              ]}
              onPress={() => {
                setTargetLanguage(lang.code);
                setTargetLangExpanded(false);
              }}
              activeOpacity={0.65}
            >
              <Text style={styles.listItemLabel}>{lang.name}</Text>
              {settings.targetLanguage === lang.code && (
                <Ionicons name="checkmark" size={18} color={theme.accent} />
              )}
            </TouchableOpacity>
          ))}

        </View>

        {/* ── Saved Works & Quotes ── */}
        <SectionHeader label="Библиотека" icon="bookmark-outline" theme={theme} />
        <View style={styles.card}>
          <TouchableOpacity
            style={[styles.listItem, styles.listItemBorder]}
            onPress={onOpenSavedWorks}
            activeOpacity={0.65}
          >
            <View style={styles.listItemLeft}>
              <Ionicons name="download-outline" size={20} color={theme.accent} />
              <Text style={styles.listItemLabel}>Сохранённые работы</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.listItem}
            onPress={onOpenQuotes}
            activeOpacity={0.65}
          >
            <View style={styles.listItemLeft}>
              <Ionicons name="chatbubble-outline" size={20} color={theme.accent} />
              <Text style={styles.listItemLabel}>Цитаты</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

        {/* ── Reset ── */}
        <TouchableOpacity
          style={styles.resetBtn}
          onPress={resetSettings}
          activeOpacity={0.7}
        >
          <Ionicons name="refresh-outline" size={16} color={theme.errorRed} />
          <Text style={styles.resetBtnText}>Reset to Defaults</Text>
        </TouchableOpacity>

        {/* Version */}
        <Text style={styles.version}>AO3 Reader β 0.5.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHeader({
  label,
  icon,
  theme,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  theme: ThemeColors;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, marginTop: 20, paddingHorizontal: 16 }}>
      <Ionicons name={icon} size={14} color={theme.textMuted} />
      <Text style={{ fontSize: 12, fontWeight: '700', color: theme.textMuted, textTransform: 'uppercase', letterSpacing: 0.8 }}>
        {label}
      </Text>
    </View>
  );
}

function SegmentedControl<T extends string>({
  options,
  selected,
  onSelect,
  theme,
}: {
  options: Array<{ value: T; label: string; icon?: keyof typeof Ionicons.glyphMap }>;
  selected: T;
  onSelect: (value: T) => void;
  theme: ThemeColors;
}) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, padding: 12 }}>
      {options.map((opt) => {
        const isActive = opt.value === selected;
        return (
          <TouchableOpacity
            key={opt.value}
            onPress={() => onSelect(opt.value)}
            activeOpacity={0.7}
            style={{
              flex: 1,
              alignItems: 'center',
              paddingVertical: 8,
              borderRadius: 8,
              backgroundColor: isActive ? theme.accent : theme.buttonBg,
              gap: 4,
            }}
          >
            {opt.icon && (
              <Ionicons
                name={opt.icon}
                size={16}
                color={isActive ? '#fff' : theme.textSecondary}
              />
            )}
            <Text
              style={{
                fontSize: 11,
                fontWeight: isActive ? '700' : '500',
                color: isActive ? '#fff' : theme.textSecondary,
              }}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function ToggleRow({
  label,
  description,
  value,
  onChange,
  theme,
  borderBottom,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  theme: ThemeColors;
  borderBottom?: boolean;
}) {
  return (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 12,
        },
        borderBottom && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border },
      ]}
    >
      <View style={{ flex: 1, marginRight: 12 }}>
        <Text style={{ fontSize: 15, color: theme.text, fontWeight: '500' }}>{label}</Text>
        {description && (
          <Text style={{ fontSize: 12, color: theme.textMuted, marginTop: 2 }}>{description}</Text>
        )}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: theme.border, true: theme.accent }}
        thumbColor={Platform.OS === 'android' ? (value ? theme.accentLight : theme.textMuted) : '#fff'}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

function makeStyles(theme: ThemeColors) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.background,
    },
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
    headerTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: theme.text,
    },
    closeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: theme.buttonBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    scroll: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 40,
    },
    card: {
      backgroundColor: theme.surface,
      borderRadius: 12,
      marginHorizontal: 16,
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.border,
    },
    listItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 13,
    },
    listItemBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
    },
    listItemBorderOnly: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
      backgroundColor: theme.surfaceElevated,
    },
    listItemLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    listItemLabel: {
      fontSize: 15,
      color: theme.text,
    },
    fontPreview: {
      fontSize: 18,
      color: theme.textSecondary,
      width: 30,
    },
    resetBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      marginHorizontal: 16,
      marginTop: 24,
      paddingVertical: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: theme.errorRed,
    },
    resetBtnText: {
      color: theme.errorRed,
      fontWeight: '600',
      fontSize: 14,
    },
    version: {
      textAlign: 'center',
      color: theme.textMuted,
      fontSize: 12,
      marginTop: 20,
    },
  });
}
