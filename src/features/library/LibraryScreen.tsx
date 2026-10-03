import { useRouter } from 'expo-router';
import { BookOpen, CaretDown, FadersHorizontal, MagnifyingGlass, X } from 'phosphor-react-native';
import React, { useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';

import { LIBRARY_THEMES, type LibraryTheme } from '@/db';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { languageByCode } from '@/lib/languages';
import {
  alpha,
  font,
  ListCard,
  PillButton,
  Screen,
  Skeleton,
  Tappable,
  Text,
  TitleRow,
  useTheme,
} from '@/ui';

import { SituationCard } from './LibraryCards';
import { LibraryFilters, type LibraryStatus } from './LibraryFilters';
import { groupOf, LEVEL_GROUPS, useLibraryItems, useLibrarySync } from './useLibrary';

/**
 * Bibliothèque (L-03, L-04) : recherche + filtres en feuille, puis une liste plate et compacte
 * qui tient à l'écran sans défiler tant que le niveau compte peu de textes.
 */
export function LibraryScreen() {
  const router = useRouter();
  const { palette } = useTheme();
  const { settings, update } = useSettings();
  const language = settings.targetLanguage;
  const group = groupOf(settings.libraryLevel).key;
  const { loading, error, retry } = useLibrarySync(language);
  const items = useLibraryItems(language, group);
  const [query, setQuery] = useState('');
  const [theme, setTheme] = useState<LibraryTheme | null>(null);
  const [status, setStatus] = useState<LibraryStatus>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const themes = LIBRARY_THEMES.filter((key) => items.some((item) => item.theme === key));
  // Un changement de langue ou de niveau ne doit jamais laisser un thème invisible actif.
  const activeTheme = theme && themes.includes(theme) ? theme : null;
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const byFilters = items.filter(
    (item) =>
      (!activeTheme || item.theme === activeTheme) &&
      (status === 'all' || (status === 'added') === !!item.exerciseId),
  );
  const filtered = byFilters.filter((item) =>
    terms.every((term) => normalize(`${item.title} ${item.situation}`).includes(term)),
  );
  const activeCount = (activeTheme ? 1 : 0) + (status !== 'all' ? 1 : 0);
  const narrowed = terms.length > 0 || activeCount > 0;
  const reset = () => {
    setTheme(null);
    setStatus('all');
  };
  const open = (itemId: string) => {
    Keyboard.dismiss();
    router.push({ pathname: '/library/[itemId]', params: { itemId } });
  };

  return (
    <Screen
      header={<TitleRow title={t('library.title')} subtitle={t('library.subtitle')} />}
      withTabBar
      gap={14}
      testID="library"
    >
      <View style={styles.toolbar}>
        <View
          style={[
            styles.search,
            { backgroundColor: palette.glass, borderColor: palette.glassBorder },
          ]}
        >
          <MagnifyingGlass size={19} color={palette.neutral[500]} />
          <TextInput
            accessibilityLabel={t('library.search')}
            placeholder={t('library.searchPlaceholder')}
            placeholderTextColor={palette.neutral[500]}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={Keyboard.dismiss}
            selectionColor={palette.accent}
            style={[styles.input, { color: palette.text }]}
          />
          {query ? (
            <Tappable
              accessibilityRole="button"
              accessibilityLabel={t('library.clearSearch')}
              onPress={() => setQuery('')}
              style={styles.clear}
            >
              <X size={17} color={palette.neutral[400]} />
            </Tappable>
          ) : null}
        </View>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={t('library.filters')}
          accessibilityHint={t('library.filtersHint')}
          onPress={() => {
            Keyboard.dismiss();
            setFiltersOpen(true);
          }}
          style={[
            styles.filterButton,
            {
              backgroundColor: activeCount ? palette.primaryFill : palette.glass,
              borderColor: activeCount ? alpha(palette.accent, 0.4) : palette.glassBorder,
            },
          ]}
        >
          <FadersHorizontal
            size={21}
            color={activeCount ? palette.accentRamp[200] : palette.neutral[300]}
          />
          {activeCount ? (
            <View style={[styles.badge, { backgroundColor: palette.accent }]}>
              <Text
                variant="caption11"
                weight="semibold"
                style={{ color: palette.onPrimary }}
                // Pastille de 18 pt : le chiffre grandit à peine.
                maxFontSizeMultiplier={1.2}
              >
                {activeCount}
              </Text>
            </View>
          ) : null}
        </Tappable>
      </View>

      <View style={styles.summary}>
        <Tappable
          accessibilityRole="button"
          accessibilityLabel={`${t('library.yourLevel')} : ${t(`library.levels.${group}`)}`}
          accessibilityHint={t('library.filtersHint')}
          onPress={() => setFiltersOpen(true)}
          pressScale={0.97}
          // 32 pt visibles, 44 pt touchables : la liste reste compacte, la cible reste confortable.
          hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
          style={styles.levelPill}
        >
          <Text variant="caption12" color="accent300" weight="semibold">
            {t(`library.levels.${group}`)}
          </Text>
          <Text variant="caption12" color="neutral500">
            {t(`library.levelCodes.${group}`)} · {languageByCode(language).label}
          </Text>
          <CaretDown size={12} color={palette.accentRamp[300]} />
        </Tappable>
        {!loading && !error ? (
          <Text variant="caption12" color="neutral500" accessibilityLiveRegion="polite">
            {t('library.results', { count: filtered.length })}
          </Text>
        ) : null}
      </View>

      {loading ? (
        <Skeleton label={t('library.loading')} testID="library-loading" />
      ) : error ? (
        <ListCard padded style={{ gap: 12 }}>
          <Text variant="body17" weight="semibold">
            {t('library.errorTitle')}
          </Text>
          <Text variant="body14" color="neutral400">
            {t('library.errorBody')}
          </Text>
          <PillButton label={t('common.retry')} variant="secondary" onPress={retry} />
        </ListCard>
      ) : !filtered.length ? (
        <ListCard padded style={styles.empty}>
          <BookOpen size={36} weight="duotone" color={palette.accentRamp[300]} />
          <Text variant="title22" align="center">
            {t(narrowed ? 'library.noResults' : 'library.emptyTitle')}
          </Text>
          <Text variant="body14" color="neutral400" align="center">
            {t(narrowed ? 'library.noResultsHint' : 'library.emptyLevel')}
          </Text>
          {narrowed ? (
            <PillButton
              label={t('library.resetFilters')}
              variant="secondary"
              onPress={() => {
                setQuery('');
                reset();
                Keyboard.dismiss();
              }}
            />
          ) : null}
        </ListCard>
      ) : (
        <View style={{ gap: 10 }}>
          {filtered.map((item) => (
            <SituationCard key={item.id} item={item} onPress={() => open(item.id)} />
          ))}
        </View>
      )}

      <LibraryFilters
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        group={group}
        onGroup={(key) => {
          setTheme(null);
          update({ libraryLevel: LEVEL_GROUPS.find((g) => g.key === key)!.setting });
        }}
        themes={themes}
        theme={activeTheme}
        onTheme={setTheme}
        status={status}
        onStatus={setStatus}
        count={byFilters.length}
        onReset={reset}
      />
    </Screen>
  );
}

function normalize(value: string) {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr').trim();
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 14,
    paddingRight: 4,
    borderWidth: 1,
    borderRadius: 16,
    minHeight: 50,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 13,
    fontFamily: font.family.regular,
    fontSize: 14,
  },
  clear: { minWidth: 42, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  filterButton: {
    width: 50,
    height: 50,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 2,
  },
  levelPill: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32 },
  empty: { paddingVertical: 32, gap: 16, alignItems: 'center' },
});
