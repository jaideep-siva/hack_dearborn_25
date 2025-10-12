import React from 'react';
import { View, Text, StyleSheet } from 'react-native';

export default function Header({ title = 'Hackdearborn' }: { title?: string }) {
  return (
    <View style={styles.header}>
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { height: 64, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0066cc', width: '100%' },
  title: { color: 'white', fontSize: 18, fontWeight: '600' },
});
