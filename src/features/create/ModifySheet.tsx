import { Microphone, PaperPlaneTilt, Stop } from 'phosphor-react-native';
import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { MODIFY_CHIPS } from '@/ai';
import { useStt } from '@/audio';
import { HitArea } from '@/features/model/HitArea';
import { t } from '@/i18n';
import { BottomSheet, IconButton, PillButton, useTheme, font } from '@/ui';

/** Les chips (36 pt) reçoivent 4 pt de zone tactile de chaque côté : 44 pt au total. */
const CHIP_SLOP = 4;

interface Props {
  visible: boolean;
  onClose: () => void;
  onSend: (instruction: string) => void;
}

/** Sheet « Demander une modification » : chips + texte libre + dictée (F-23). */
export function ModifySheet({ visible, onClose, onSend }: Props) {
  // Remonter le corps à chaque ouverture remet chips, texte et dictée à zéro.
  const [openCount, setOpenCount] = useState(0);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setOpenCount((n) => n + 1);
  }
  return (
    <BottomSheet visible={visible} onClose={onClose} title={t('create.askChange')}>
      <ModifyBody key={openCount} onSend={onSend} />
    </BottomSheet>
  );
}

function ModifyBody({ onSend }: { onSend: (instruction: string) => void }) {
  const { palette } = useTheme();
  const [chip, setChip] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [dictated, setDictated] = useState(false);
  const stt = useStt('fr-FR');

  // Le texte affiché vient de la dictée tant que l'utilisateur n'a pas retapé.
  const text = dictated ? stt.transcript : typed;
  const instruction = [chip, text.trim()].filter(Boolean).join('. ');

  const toggleDictation = async () => {
    if (stt.isListening) {
      stt.stop();
      return;
    }
    // La dictée complète la demande déjà tapée au lieu de l'effacer ; sans micro (refus,
    // module absent), le texte tapé reste affiché.
    const ok = await stt.start(text);
    if (ok) setDictated(true);
  };

  return (
    <>
      {/* Chaque chip a 44 pt de zone tactile ; l'écart entre lignes passe de 8 pt à 0 pour
          garder le même pas (36 + 8), et la marge négative garde la place de la rangée. */}
      <View style={styles.chips}>
        {MODIFY_CHIPS.map((c) => (
          <HitArea key={c} slop={CHIP_SLOP} onPress={() => setChip(chip === c ? null : c)}>
            <PillButton
              label={c}
              variant="secondary"
              height={36}
              block={false}
              selected={chip === c}
              onPress={() => setChip(chip === c ? null : c)}
            />
          </HitArea>
        ))}
      </View>
      <View style={[styles.box, { borderColor: palette.glassBorder, backgroundColor: palette.bg }]}>
        <TextInput
          value={text}
          onChangeText={(v) => {
            setDictated(false);
            setTyped(v);
          }}
          multiline
          placeholder={t('create.modifyPlaceholder')}
          placeholderTextColor={palette.neutral[600]}
          accessibilityLabel={t('create.askChange')}
          style={[styles.input, { color: palette.text }]}
        />
        <IconButton
          size={34}
          variant="accent"
          accessibilityLabel={
            stt.isListening ? t('create.dictateStop') : t('create.dictateRequest')
          }
          onPress={() => void toggleDictation()}
          icon={
            stt.isListening ? (
              <Stop size={15} weight="fill" color={palette.accentRamp[300]} />
            ) : (
              <Microphone size={15} weight="fill" color={palette.accentRamp[300]} />
            )
          }
        />
      </View>
      <PillButton
        label={t('create.send')}
        height={48}
        dimmed={!instruction}
        disabled={!instruction}
        onPress={() => onSend(instruction)}
        icon={<PaperPlaneTilt size={16} />}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 8,
    rowGap: 0,
    marginVertical: -CHIP_SLOP,
  },
  box: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    paddingLeft: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    minHeight: 84,
  },
  input: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    fontFamily: font.family.regular,
    padding: 0,
    textAlignVertical: 'top',
    minHeight: 60,
  },
});
