/* Mock Jest d'expo-notifications. */
export const SchedulableTriggerInputTypes = { DAILY: 'daily', CALENDAR: 'calendar' };
export const AndroidImportance = { HIGH: 4 };
export const getPermissionsAsync = jest.fn(async () => ({ granted: true }));
export const requestPermissionsAsync = jest.fn(async () => ({ granted: true }));
export const cancelAllScheduledNotificationsAsync = jest.fn(async () => {});
export const scheduleNotificationAsync = jest.fn(async () => 'notif-id');
export const setNotificationHandler = jest.fn();
export const setNotificationChannelAsync = jest.fn(async () => {});
export const getLastNotificationResponseAsync = jest.fn(async () => null);
export const addNotificationResponseReceivedListener = jest.fn(() => ({ remove: jest.fn() }));
