import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BigButton from '../components/BigButton';
import colors from '../styles/colors';

export default function AboutScreen() {
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <Text style={styles.title}>About this app</Text>
      <Text style={styles.body}>Made with React Native and Expo.</Text>
      <BigButton title="Back" onPress={() => { /* navigation not available here; use header */ }} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', padding: 20 },
  title: { fontSize: 22, marginBottom: 8, color: colors.text },
  body: { color: colors.muted, marginBottom: 16 },
});
