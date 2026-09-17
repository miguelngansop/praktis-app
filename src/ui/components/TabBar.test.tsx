import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import React from 'react';

import { router } from '@/test/mocks/expo-router';
import { fireEvent, renderWithProviders, screen } from '@/test/render';

import { TabBar } from './TabBar';

const tabs = [
  { name: 'index', title: 'Entraîner' },
  { name: 'history', title: 'Historique' },
  { name: 'archives', title: 'Archives' },
  { name: 'settings', title: 'Réglages' },
];

function renderBar(index = 0) {
  const navigate = jest.fn();
  const emit = jest.fn().mockReturnValue({ defaultPrevented: false });
  const props = {
    state: { index, routes: tabs.map(({ name }) => ({ key: name, name })) },
    descriptors: Object.fromEntries(tabs.map(({ name, title }) => [name, { options: { title } }])),
    navigation: { navigate, emit },
  } as unknown as BottomTabBarProps;
  renderWithProviders(<TabBar {...props} />);
  return { navigate, emit };
}

beforeEach(() => jest.clearAllMocks());

it.each(tabs)('ouvre la création depuis $title sans changer l’onglet sélectionné', (tab) => {
  const { navigate, emit } = renderBar(tabs.indexOf(tab));

  fireEvent.press(screen.getByRole('button', { name: 'Créer un entraînement' }));

  expect(router.push).toHaveBeenCalledWith('/create/context');
  expect(screen.getAllByRole('tab')).toHaveLength(4);
  expect(screen.getByRole('tab', { selected: true })).toBe(
    screen.getByRole('tab', { name: tab.title }),
  );
  expect(navigate).not.toHaveBeenCalled();
  expect(emit).not.toHaveBeenCalled();
});

it('conserve la navigation des onglets à droite du bouton central', () => {
  const { navigate, emit } = renderBar();

  fireEvent.press(screen.getByRole('tab', { name: 'Archives' }));
  expect(emit).toHaveBeenCalledWith({
    type: 'tabPress',
    target: 'archives',
    canPreventDefault: true,
  });
  expect(navigate).toHaveBeenCalledWith('archives');
  expect(router.push).not.toHaveBeenCalled();

  emit.mockReturnValueOnce({ defaultPrevented: true });
  fireEvent.press(screen.getByRole('tab', { name: 'Réglages' }));
  expect(navigate).toHaveBeenCalledTimes(1);
});
