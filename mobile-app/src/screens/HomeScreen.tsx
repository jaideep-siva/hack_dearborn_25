import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import BigButton from '../components/BigButton';
import colors from '../styles/colors';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../App';

type Props = NativeStackScreenProps<RootStackParamList, 'Scene'>;

export default function HomeScreen({ navigation }: Props) {
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}> 
      <Text style={styles.title}>Hackdearborn Guide</Text>
      <Text style={styles.subtitle}>Assistive navigation for visually impaired users</Text>

      <View style={styles.buttons}>
        <BigButton title="Describe Scene" onPress={() => navigation.navigate('Scene')} />
        <BigButton title="Settings" onPress={() => navigation.navigate('Settings')} style={{ backgroundColor: colors.surface }} />
        <BigButton title="About" onPress={() => navigation.navigate('About')} style={{ backgroundColor: colors.muted }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', padding: 20 },
  title: { fontSize: 26, fontWeight: '700', marginTop: 8, color: colors.text },
  subtitle: { fontSize: 14, color: colors.muted, marginVertical: 12, textAlign: 'center' },
  buttons: { marginTop: 24, width: '100%', alignItems: 'center' },
});
