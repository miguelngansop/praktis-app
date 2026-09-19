import { useSSO } from '@clerk/expo/experimental';
import * as AuthSession from 'expo-auth-session';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { AppleLogo, ArrowRight, CaretLeft, GoogleLogo } from 'phosphor-react-native';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeInRight,
  FadeOutLeft,
  useReducedMotion,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { clerkErrorMessage, ssoProviders, type SsoProvider } from '@/auth';
import { t } from '@/i18n';
import { log } from '@/lib/log';
import { Aurora, PillButton, Tappable, Text, font, radius, useTheme } from '@/ui';

import { BrandOrb } from './BrandOrb';
import { CODE_LENGTH, CodeInput } from './CodeInput';
import { useEmailSignIn } from './useEmailSignIn';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Connexion et inscription en un seul geste : e-mail → code à 6 chiffres, vérifié dès le
 * dernier chiffre. Apple / Google apparaissent sous le champ quand `EXPO_PUBLIC_CLERK_SSO`
 * les active. L'orbe en haut est le seul mouvement autonome ; tout le reste répond au doigt.
 */
export function SignInScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const flow = useEmailSignIn();
  const [address, setAddress] = useState('');
  const [code, setCode] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const [ssoBusy, setSsoBusy] = useState<SsoProvider | null>(null);
  const [ssoError, setSsoError] = useState<string | null>(null);
  const { startSSOFlow } = useSSO();
  const providers = ssoProviders();

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void WebBrowser.warmUpAsync();
    return () => {
      void WebBrowser.coolDownAsync();
    };
  }, []);

  const emailValid = EMAIL_RE.test(address.trim());
  const emailHint = touched && address.trim() && !emailValid ? t('auth.errors.invalidEmail') : null;

  const submitEmail = async () => {
    setTouched(true);
    if (!emailValid || flow.busy) return;
    Keyboard.dismiss();
    await flow.sendCode(address);
  };

  // Le code se vérifie tout seul au sixième chiffre ; refusé, il s'efface pour recommencer.
  const onCode = async (next: string) => {
    setCode(next);
    if (next.length !== CODE_LENGTH || flow.busy) return;
    const ok = await flow.verify(next);
    if (!ok) setCode('');
  };

  const sso = async (provider: SsoProvider) => {
    setSsoError(null);
    setSsoBusy(provider);
    try {
      const { createdSessionId, signIn, signUp } = await startSSOFlow({
        strategy: provider === 'apple' ? 'oauth_apple' : 'oauth_google',
        redirectUrl: AuthSession.makeRedirectUri({ scheme: 'praktis', path: 'sso-callback' }),
      });
      // Session activée par le hook. Sans session mais avec un statut : il manque une
      // information (cas non géré ici) ; sans rien : l'utilisateur a fermé le navigateur.
      if (!createdSessionId && (signIn?.status || signUp?.status)) {
        log.warn('auth: sso incomplet', { signIn: signIn?.status, signUp: signUp?.status });
        setSsoError(t('auth.errors.generic'));
      }
    } catch (e) {
      log.handled(e, { where: 'sso' });
      setSsoError(clerkErrorMessage(e));
    } finally {
      setSsoBusy(null);
    }
  };

  const error = flow.error ?? ssoError;
  const orbState = flow.success ? 'success' : flow.busy || ssoBusy ? 'busy' : 'idle';
  const enter = reduced ? undefined : FadeInRight.duration(260);
  const exit = reduced ? undefined : FadeOutLeft.duration(180);

  return (
    <View style={[styles.flex, { backgroundColor: palette.bg }]} testID="sign-in">
      <Aurora />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 16) + 8 },
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          showsVerticalScrollIndicator={false}
        >
          {/* Retour à l'adresse, seulement à l'étape du code. */}
          <View style={styles.topRow}>
            {flow.step === 'code' && !flow.success ? (
              <Animated.View entering={reduced ? undefined : FadeIn.duration(200)}>
                <PillButton
                  label={t('auth.changeEmail')}
                  variant="ghost"
                  height={36}
                  block={false}
                  disabled={flow.busy}
                  icon={<CaretLeft size={16} weight="bold" color={palette.accentRamp[300]} />}
                  style={{ marginLeft: -14 }}
                  onPress={() => {
                    setCode('');
                    void flow.restart();
                  }}
                />
              </Animated.View>
            ) : null}
          </View>

          <View style={styles.orb}>
            <BrandOrb state={orbState} size={76} />
          </View>

          {flow.step === 'email' ? (
            <Animated.View key="email" entering={enter} exiting={exit} style={styles.step}>
              <View style={styles.heading}>
                <Text variant="title34" style={styles.wordmark} accessibilityRole="header">
                  {t('app.name')}
                </Text>
                <Text variant="body17" color="neutral500" style={styles.tagline}>
                  {t('auth.tagline')}
                </Text>
              </View>

              <View style={styles.form}>
                <View
                  style={[
                    styles.field,
                    {
                      backgroundColor: palette.glass,
                      borderColor: emailHint
                        ? palette.danger
                        : emailFocused
                          ? palette.accent
                          : palette.glassBorder,
                      borderWidth: emailFocused || emailHint ? 1.5 : StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  <TextInput
                    value={address}
                    onChangeText={setAddress}
                    onFocus={() => setEmailFocused(true)}
                    onBlur={() => {
                      setEmailFocused(false);
                      setTouched(true);
                    }}
                    onSubmitEditing={submitEmail}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    returnKeyType="send"
                    editable={!flow.busy}
                    placeholder={t('auth.emailPlaceholder')}
                    placeholderTextColor={palette.neutral[600]}
                    accessibilityLabel={t('auth.emailLabel')}
                    testID="sign-in-email"
                    style={[styles.input, { color: palette.text }]}
                  />
                </View>
                {emailHint ? (
                  <Text variant="caption13" color="danger" style={styles.hint}>
                    {emailHint}
                  </Text>
                ) : null}
                <PillButton
                  label={flow.busy ? t('auth.sending') : t('auth.sendCode')}
                  onPress={submitEmail}
                  dimmed={!emailValid}
                  disabled={flow.busy}
                  icon={
                    flow.busy ? (
                      <ActivityIndicator size="small" color={palette.onPrimary} />
                    ) : (
                      <ArrowRight size={18} weight="bold" color={palette.onPrimary} />
                    )
                  }
                  testID="sign-in-send"
                />
                <Text variant="caption13" color="neutral500" style={styles.reassure}>
                  {t('auth.noPassword')}
                </Text>
              </View>

              {providers.length ? (
                <View style={styles.sso}>
                  <View style={styles.divider}>
                    <View style={[styles.rule, { backgroundColor: palette.divider }]} />
                    <Text variant="caption12" color="neutral500">
                      {t('auth.or')}
                    </Text>
                    <View style={[styles.rule, { backgroundColor: palette.divider }]} />
                  </View>
                  {providers.map((p) => (
                    <Tappable
                      key={p}
                      accessibilityRole="button"
                      accessibilityLabel={t(`auth.sso.${p}`)}
                      accessibilityState={{ disabled: !!ssoBusy || flow.busy }}
                      disabled={!!ssoBusy || flow.busy}
                      onPress={() => void sso(p)}
                      pressScale={0.97}
                      style={[
                        styles.ssoButton,
                        { backgroundColor: palette.glass, borderColor: palette.glassBorder },
                        ssoBusy && ssoBusy !== p ? { opacity: 0.45 } : null,
                      ]}
                    >
                      {ssoBusy === p ? (
                        <ActivityIndicator size="small" color={palette.text} />
                      ) : p === 'apple' ? (
                        <AppleLogo size={20} weight="fill" color={palette.text} />
                      ) : (
                        <GoogleLogo size={20} weight="bold" color={palette.text} />
                      )}
                      <Text variant="body15" weight="medium">
                        {ssoBusy === p ? t('auth.opening') : t(`auth.sso.${p}`)}
                      </Text>
                    </Tappable>
                  ))}
                </View>
              ) : null}
            </Animated.View>
          ) : (
            <Animated.View key="code" entering={enter} exiting={exit} style={styles.step}>
              <View style={styles.heading}>
                <Text variant="title28" accessibilityRole="header">
                  {flow.success ? t('auth.successTitle') : t('auth.codeTitle')}
                </Text>
                <Text variant="body15" color="neutral500" style={styles.tagline}>
                  {flow.success ? t('auth.successBody') : t('auth.codeIntro')}{' '}
                  {flow.success ? null : (
                    <Text variant="body15" weight="medium">
                      {flow.email}
                    </Text>
                  )}
                </Text>
              </View>

              <View style={styles.form}>
                <CodeInput
                  value={code}
                  onChange={(v) => void onCode(v)}
                  busy={flow.busy || flow.success}
                  invalid={!!flow.error}
                  autoFocus
                  accessibilityLabel={t('auth.codeLabel')}
                  testID="sign-in-code"
                />
                <Text
                  variant="caption13"
                  color="neutral500"
                  align="center"
                  accessibilityLiveRegion="polite"
                  style={styles.status}
                >
                  {flow.busy ? t('auth.verifying') : flow.success ? ' ' : t('auth.codeHint')}
                </Text>
                {!flow.success ? (
                  <Pressable
                    onPress={() => void flow.resend()}
                    disabled={flow.cooldown > 0 || flow.busy}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: flow.cooldown > 0 || flow.busy }}
                    hitSlop={8}
                    style={styles.resend}
                    testID="sign-in-resend"
                  >
                    <Text
                      variant="body15"
                      weight="medium"
                      color={flow.cooldown > 0 ? 'neutral500' : 'accent300'}
                    >
                      {flow.cooldown > 0
                        ? t('auth.resendIn', { seconds: flow.cooldown })
                        : t('auth.resend')}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </Animated.View>
          )}

          {error ? (
            <Animated.View entering={reduced ? undefined : FadeIn.duration(180)}>
              <Text
                variant="caption13"
                color="danger"
                align="center"
                accessibilityLiveRegion="assertive"
                testID="sign-in-error"
              >
                {error}
              </Text>
            </Animated.View>
          ) : null}

          <View style={styles.footer}>
            <Text variant="caption12" color="neutral500" align="center">
              {t('auth.legal')}{' '}
              <Text
                variant="caption12"
                color="accent300"
                accessibilityRole="link"
                onPress={() => router.push('/privacy')}
              >
                {t('settings.privacy')}
              </Text>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 24 },
  topRow: { height: 36, flexDirection: 'row', alignItems: 'center' },
  orb: { alignItems: 'center', marginTop: 4, marginBottom: 4 },
  step: { gap: 26 },
  heading: { gap: 8, alignItems: 'center' },
  wordmark: { fontSize: 36, lineHeight: 42, letterSpacing: -1.3 },
  tagline: { textAlign: 'center', maxWidth: 300 },
  form: { gap: 12 },
  field: { borderRadius: radius.lg, paddingHorizontal: 16, height: 54, justifyContent: 'center' },
  input: { fontSize: 17, fontFamily: font.family.regular, padding: 0, height: '100%' },
  hint: { paddingHorizontal: 4, marginTop: -4 },
  reassure: { textAlign: 'center', alignSelf: 'center', maxWidth: 320, marginTop: 2 },
  sso: { gap: 10 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  ssoButton: {
    height: 50,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  status: { minHeight: 18 },
  resend: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  footer: { marginTop: 'auto', paddingTop: 28, paddingHorizontal: 8 },
});
