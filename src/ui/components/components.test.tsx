import { Bell } from 'phosphor-react-native';
import React from 'react';
import { Text as RNText } from 'react-native';

import { fireEvent, renderWithProviders, screen, act } from '@/test/render';

import {
  BottomSheet,
  IconButton,
  ListCard,
  ListRow,
  MicButton,
  PillButton,
  Screen,
  Skeleton,
  Sparkline,
  Text,
  Toggle,
  Waveform,
  useToast,
} from '.';

describe('Text', () => {
  it('rend la variante et la couleur', () => {
    renderWithProviders(
      <Text variant="title34" color="accent300">
        Praktis
      </Text>,
    );
    expect(screen.getByText('Praktis')).toBeTruthy();
  });
});

describe('PillButton', () => {
  it('appelle onPress', () => {
    const onPress = jest.fn();
    renderWithProviders(<PillButton label="Générer" onPress={onPress} />);
    fireEvent.press(screen.getByRole('button', { name: 'Générer' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('ne déclenche rien quand désactivé', () => {
    const onPress = jest.fn();
    renderWithProviders(<PillButton label="X" onPress={onPress} disabled />);
    fireEvent.press(screen.getByText('X'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('IconButton', () => {
  it('a un label accessible', () => {
    renderWithProviders(<IconButton accessibilityLabel="Rappels" icon={<Bell />} badge />);
    expect(screen.getByLabelText('Rappels')).toBeTruthy();
  });
});

describe('ListCard / ListRow', () => {
  it('affiche titre, sous-titre et valeur', () => {
    const onPress = jest.fn();
    renderWithProviders(
      <ListCard>
        <ListRow first title="Langue" value="Anglais" onPress={onPress} />
        <ListRow title="Accent" subtitle="Américain" />
      </ListCard>,
    );
    fireEvent.press(screen.getByText('Langue'));
    expect(onPress).toHaveBeenCalled();
    expect(screen.getByText('Américain')).toBeTruthy();
  });
});

describe('Toggle', () => {
  it('bascule la valeur', () => {
    const onChange = jest.fn();
    renderWithProviders(<Toggle value={false} onChange={onChange} accessibilityLabel="Garder" />);
    fireEvent.press(screen.getByRole('switch'));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('BottomSheet', () => {
  it('affiche le titre et ferme', () => {
    const onClose = jest.fn();
    renderWithProviders(
      <BottomSheet visible title="Langue à apprendre" onClose={onClose}>
        <RNText>contenu</RNText>
      </BottomSheet>,
    );
    expect(screen.getByText('Langue à apprendre')).toBeTruthy();
    fireEvent.press(screen.getAllByLabelText('Fermer')[1]!);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Toast', () => {
  it('affiche puis masque le message', () => {
    jest.useFakeTimers();
    function Trigger() {
      const { flash } = useToast();
      return <PillButton label="Go" onPress={() => flash('Session enregistrée')} />;
    }
    renderWithProviders(<Trigger />);
    fireEvent.press(screen.getByText('Go'));
    expect(screen.getByText('Session enregistrée')).toBeTruthy();
    act(() => {
      jest.advanceTimersByTime(2300);
    });
    expect(screen.queryByText('Session enregistrée')).toBeNull();
    jest.useRealTimers();
  });
});

describe('Sparkline / Waveform / MicButton / Skeleton / Screen', () => {
  it('rendent sans erreur dans les deux thèmes', () => {
    for (const theme of ['dark', 'light'] as const) {
      const r = renderWithProviders(
        <Screen header={<Text>Header</Text>} withTabBar>
          <Sparkline values={[2, 3, 4, 5]} testID="spark" />
          <Sparkline values={[]} proportional />
          <Waveform active testID="wave" />
          <MicButton recording={false} onPress={() => {}} testID="mic" />
          <Skeleton label="L'IA réécrit le modèle…" />
        </Screen>,
        { theme },
      );
      expect(r.getByTestId('spark')).toBeTruthy();
      expect(r.getByTestId('wave')).toBeTruthy();
      expect(r.getByLabelText('Commencer à enregistrer')).toBeTruthy();
      expect(r.getByText("L'IA réécrit le modèle…")).toBeTruthy();
      r.unmount();
    }
  });
});
