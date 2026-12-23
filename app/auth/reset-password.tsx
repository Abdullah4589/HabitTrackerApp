import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { supabase } from '../../src/supabase';
import { useStore } from '../../src/store';
import { Radii, Shadows, Spacing } from '../../src/theme';
import { useTheme } from '../../src/useTheme';

export default function ResetPassword() {
  const router = useRouter();
  const { colors } = useTheme();
  const setPasswordRecovery = useStore(s => s.setPasswordRecovery);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [focusedField, setFocusedField] = useState<'password' | 'confirm' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const handleReset = async () => {
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    setError('');
    const { error: err } = await supabase.auth.updateUser({ password });
    if (err) {
      setLoading(false);
      setError(err.message);
      return;
    }
    await supabase.auth.signOut();
    setPasswordRecovery(false);
    setLoading(false);
    setDone(true);
  };

  if (done) {
    return (
      <View style={[styles.safe, { backgroundColor: colors.bg }]}>
        <View style={styles.center}>
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.doneTitle, { color: colors.textPrimary }]}>Password updated!</Text>
            <Text style={[styles.doneBody, { color: colors.textMuted }]}>
              Sign in with your new password.
            </Text>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.accent }]}
              onPress={() => router.replace('/auth')}
              activeOpacity={0.85}
            >
              <Text style={[styles.btnText, { color: colors.textOnAccent }]}>Sign In</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: colors.textPrimary }]}>Set new password</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>
          Choose a strong password for your account.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>New password</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.cardElevated,
                  borderColor: focusedField === 'password' ? colors.accent : colors.border,
                  color: colors.textPrimary,
                },
              ]}
              placeholder="At least 6 characters"
              placeholderTextColor={colors.textSubtle}
              value={password}
              onChangeText={setPassword}
              onFocus={() => setFocusedField('password')}
              onBlur={() => setFocusedField(null)}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
            />
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Confirm password</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.cardElevated,
                  borderColor: focusedField === 'confirm' ? colors.accent : colors.border,
                  color: colors.textPrimary,
                },
              ]}
              placeholder="Repeat your password"
              placeholderTextColor={colors.textSubtle}
              value={confirm}
              onChangeText={setConfirm}
              onFocus={() => setFocusedField('confirm')}
              onBlur={() => setFocusedField(null)}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={handleReset}
            />
          </View>

          {!!error && (
            <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
              <Text style={[styles.error, { color: colors.rose }]}>{error}</Text>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.btn,
              { backgroundColor: colors.accent },
              (!password || !confirm || loading) && styles.btnDisabled,
            ]}
            onPress={handleReset}
            disabled={!password || !confirm || loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={colors.textOnAccent} />
            ) : (
              <Text style={[styles.btnText, { color: colors.textOnAccent }]}>Update Password</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xl,
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    marginBottom: Spacing.lg,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 20,
    width: '100%',
    maxWidth: 400,
    gap: 14,
    ...Shadows.card,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  input: {
    borderRadius: Radii.sm,
    borderWidth: 1,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  errorBox: {
    borderRadius: Radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  error: {
    fontSize: 13,
    fontWeight: '500',
  },
  btn: {
    borderRadius: Radii.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 2,
    ...Shadows.soft,
  },
  btnDisabled: { opacity: 0.45 },
  btnText: {
    fontSize: 15,
    fontWeight: '600',
  },
  doneTitle: { fontSize: 20, fontWeight: '700' },
  doneBody: { fontSize: 14.5, lineHeight: 21 },
});
