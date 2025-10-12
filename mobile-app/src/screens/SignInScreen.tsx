import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, Image, KeyboardAvoidingView, Platform, TouchableOpacity } from 'react-native';
import colors from '../styles/colors';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BigButton from '../components/BigButton';

export default function SignInScreen({ navigation }: any) {
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem('@username');
        if (saved) setUsername(saved);
      } catch (e) {
        // ignore
      }
      setLoading(false);
    })();
  }, []);

  async function doLogin() {
    if (!username || !password) return;
    try {
      setSubmitting(true);
      await AsyncStorage.setItem('@username', username || '');
    } catch (e) {
      // ignore
    } finally {
      setSubmitting(false);
    }
    navigation.replace('Scene');
  }

  // attempt to load a bundled logo; fall back to a neutral placeholder if not present
  let Logo: any = null;
  try {
    // eslint-disable-next-line global-require
    Logo = require('../../assets/logo.png');
  } catch (e) {
    Logo = null;
  }

  return (
    <KeyboardAvoidingView style={styles.outer} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <View style={styles.container}>
        {Logo ? (
          // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
          <Image source={Logo} style={styles.logo} />
        ) : (
          <View style={styles.logoPlaceholder} />
        )}
        <Text style={styles.title}>Welcome back</Text>
        <Text style={styles.subtitle}>Sign in to access your scene tools</Text>

        <TextInput
          placeholder="Username"
          value={username}
          onChangeText={setUsername}
          style={styles.input}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          onSubmitEditing={() => { /* focus password if desired */ }}
        />

        <View style={styles.passwordRow}>
          <TextInput
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            style={[styles.input, { flex: 1, marginRight: 8 }]}
            secureTextEntry={!showPassword}
            returnKeyType="done"
            onSubmitEditing={doLogin}
          />
          <TouchableOpacity onPress={() => setShowPassword((s) => !s)} style={styles.showBtn}>
            <Text style={styles.showText}>{showPassword ? 'Hide' : 'Show'}</Text>
          </TouchableOpacity>
        </View>

        <BigButton
          title={submitting ? 'Signing in…' : 'Sign in'}
          onPress={doLogin}
          disabled={submitting || loading || username.trim().length === 0 || password.trim().length === 0}
          style={styles.loginButton}
        />

        <Text style={styles.small}>By continuing you agree to the app terms.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  outer: { flex: 1 },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#fff' },
  logo: { width: 96, height: 96, marginBottom: 18, borderRadius: 18, backgroundColor: '#eee' },
  logoPlaceholder: { width: 96, height: 96, marginBottom: 18, borderRadius: 18, backgroundColor: '#f0f0f0', borderWidth: 1, borderColor: '#e0e0e0' },
  title: { fontSize: 26, fontWeight: '700', marginBottom: 6 },
  subtitle: { color: '#666', marginBottom: 18 },
  input: { width: '100%', borderWidth: 1, borderColor: '#e2e2e2', padding: 12, borderRadius: 10, marginBottom: 12, backgroundColor: '#fafafa' },
  passwordRow: { width: '100%', flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  showBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: '#eee' },
  showText: { color: '#333', fontWeight: '600' },
  loginButton: {
    marginTop: 8,
    backgroundColor: colors.primary,
    width: '100%',
    alignSelf: 'stretch',
    paddingVertical: 12,
    borderRadius: 12,
    minHeight: 44,
  },
  small: { marginTop: 14, fontSize: 12, color: '#999' },
});
