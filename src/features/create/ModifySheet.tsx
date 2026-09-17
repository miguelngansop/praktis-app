import { Microphone, PaperPlaneTilt, Stop } from 'phosphor-react-native';
import React, { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { MODIFY_CHIPS } from '@/ai';
import { useStt } from '@/audio';
import { t } from '@/i18n';
import { BottomSheet, IconButton, PillButton, useTheme, font } from '@/ui';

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

  const toggleDictation = () => {
    if (stt.isListening) {
      stt.stop();
      return;
    }
    setDictated(true);
    void stt.start();
  };

  return (
    <>
      <View style={styles.chips}>
        {MODIFY_CHIPS.map((c) => (
          <PillButton
            key={c}
            label={c}
            variant="secondary"
            height={36}
            block={false}
            selected={chip === c}
            onPress={() => setChip(chip === c ? null : c)}
          />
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
          accessibilityLabel={stt.isListening ? 'Arrêter la dictée' : 'Dicter la demande'}
          onPress={toggleDictation}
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
        icon={<PaperPlaneTilt size={16} color={palette.accentRamp[100]} />}
      />
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
