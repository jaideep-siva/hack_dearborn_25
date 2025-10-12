import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ViewStyle } from 'react-native';
import colors from '../styles/colors';

export default function BigButton({ title, onPress, style, disabled }: { title: string; onPress?: () => void; style?: ViewStyle; disabled?: boolean }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      style={[styles.btn, style, disabled ? styles.disabled : null]}
      onPress={() => { if (!disabled && onPress) onPress(); }}
    >
      <Text style={styles.text}>{title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 100,
    flexBasis: 0,
    flexGrow: 1,
    marginVertical: 6,
  },
  text: { color: 'white', fontSize: 18, fontWeight: '600' },
  disabled: { opacity: 0.5 },
});
