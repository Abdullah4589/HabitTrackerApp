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
import { Radii, Shadows, Spacing } from '../../src/theme';
import { useTheme } from '../../src/useTheme';

export default function ForgotPassword() {
  const router = useRouter();
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [focused, setFocused] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSend = async () => {
    if (!email.trim()) return;
    setLoading(true);
    setError('');
    const { error: err } = await supabase.auth.resetPasswordForEmail(
      email.trim().toLowerCase(),
      { redirectTo: 'habittrackerapp://auth/reset-password' },
    );
    setLoading(false);
    if (err) {
      setError(err.message);
    } else {
      setSent(true);
    }
  };

  return (
    <View style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={[styles.backText, { color: colors.accent }]}>← Back</Text>
        </TouchableOpacity>

        <Text style={[styles.title, { color: colors.textPrimary }]}>Forgot password?</Text>

        {sent ? (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.successTitle, { color: colors.textPrimary }]}>Check your email</Text>
            <Text style={[styles.successBody, { color: colors.textMuted }]}>
              We sent a reset link to{'\n'}
              <Text style={[styles.emailText, { color: colors.textPrimary }]}>
                {email.trim().toLowerCase()}
              </Text>
              {'\n\n'}Open the email on your device and tap the link to set a new password.
            </Text>
            <TouchableOpacity
              style={[styles.btn, { backgroundColor: colors.accent }]}
              onPress={() => router.replace('/auth')}
              activeOpacity={0.85}
            >
              <Text style={[styles.btnText, { color: colors.textOnAccent }]}>Back to Sign In</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.subtitle, { color: colors.textMuted }]}>
              Enter your email and we'll send you a link to reset your password.
            </Text>
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Email</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.cardElevated,
                    borderColor: focused ? colors.accent : colors.border,
                    color: colors.textPrimary,
                  },
                ]}
                placeholder="you@example.com"
                placeholderTextColor={colors.textSubtle}
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="done"
                onSubmitEditing={handleSend}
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
                (!email.trim() || loading) && styles.btnDisabled,
              ]}
              onPress={handleSend}
              disabled={!email.trim() || loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color={colors.textOnAccent} />
              ) : (
                <Text style={[styles.btnText, { color: colors.textOnAccent }]}>Send Reset Link</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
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
  backBtn: { marginBottom: Spacing.lg },
  backText: { fontSize: 14, fontWeight: '600' },
  title: {
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -0.6,
    marginBottom: Spacing.md,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 20,
    gap: 14,
    ...Shadows.card,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 21,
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
  successTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  successBody: {
    fontSize: 14.5,
    lineHeight: 22,
  },
  emailText: { fontWeight: '600' },
});
