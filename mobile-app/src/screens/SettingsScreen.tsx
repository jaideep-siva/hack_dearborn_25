import React, { useEffect, useState } from 'react';
import { View, Text, Button, StyleSheet, Platform, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BigButton from '../components/BigButton';
import colors from '../styles/colors';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@user_settings';

type Settings = {
  speechRate: number; // 0.5 - 2.0
  verbosity: 'short' | 'detailed';
  highContrast?: boolean;
};

const defaultSettings: Settings = { speechRate: 1.0, verbosity: 'detailed', highContrast: false };

export default function SettingsScreen() {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) setSettings(JSON.parse(raw));
      } catch (e) {
        console.warn('Failed to load settings', e);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  async function save(newSettings: Settings) {
    setSettings(newSettings);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(newSettings));
    } catch (e) {
      console.warn('Failed to save settings', e);
    }
  }

  if (!loaded) return <SafeAreaView style={styles.center}><Text>Loading...</Text></SafeAreaView>;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={styles.label}>Speech rate: {settings.speechRate.toFixed(2)}</Text>
      {/* Slider differs across platforms; use community slider when available, otherwise show numeric input */}
      <View style={{ height: 8 }} />
      <SliderFallback
        value={settings.speechRate}
        onChange={(v: number) => setSettings({ ...settings, speechRate: v })}
        onComplete={(v: number) => save({ ...settings, speechRate: v })}
      />

      <View style={{ height: 16 }} />
      <Text style={styles.label}>Verbosity</Text>
      <View style={{ height: 8 }} />
      <BigButton
        title={`Current: ${settings.verbosity}`}
        onPress={() => save({ ...settings, verbosity: settings.verbosity === 'short' ? 'detailed' : 'short' })}
      />

      <View style={{ height: 24 }} />
      <View style={{ height: 16 }} />
      <Text style={styles.label}>High contrast mode</Text>
      <BigButton
        title={`High contrast: ${settings.highContrast ? 'On' : 'Off'}`}
        onPress={() => save({ ...settings, highContrast: !settings.highContrast })}
      />

      <View style={{ height: 24 }} />
      <BigButton title="Reset to defaults" onPress={() => save(defaultSettings)} />
    </SafeAreaView>
  );
}

// SliderFallback: try to load @react-native-community/slider at runtime; if not available (web), render a numeric input
function SliderFallback({ value, onChange, onComplete }: any) {
  // runtime require to avoid bundler errors on web
  let SliderComp: any = null;
  try {
    // eslint-disable-next-line global-require
    SliderComp = require('@react-native-community/slider').default;
  } catch (e) {
    SliderComp = null;
  }

  if (SliderComp) {
    return (
      // @ts-ignore
      <SliderComp
        minimumValue={0.5}
        maximumValue={2.0}
        step={0.05}
        value={value}
        onValueChange={onChange}
        onSlidingComplete={onComplete}
      />
    );
  }

  // fallback: numeric input for web
  return (
    <TextInput
      keyboardType="numeric"
      value={String(value)}
      onChangeText={(t) => {
        const n = parseFloat(t) || 0.5;
        const clamped = Math.max(0.5, Math.min(2.0, n));
        onChange(clamped);
      }}
      onBlur={() => onComplete(value)}
      style={{ borderWidth: 1, borderColor: '#ddd', padding: 8, borderRadius: 8 }}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 20 },
  label: { fontSize: 18, marginBottom: 8 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
