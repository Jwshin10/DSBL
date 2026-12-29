import * as TaskManager from 'expo-task-manager';

import { arrivals } from '../app';
import '../tasks';

jest.mock('expo-background-task', () => ({ BackgroundTaskResult: { Success: 'success', Failed: 'failed' } }));
jest.mock('expo-location', () => ({ GeofencingEventType: { Enter: 1, Exit: 2 } }));
jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn() }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('../native/arrivals', () => ({ GEOFENCE_TASK: 'geofences' }));
jest.mock('../native/system', () => ({ inExpoGo: false }));
jest.mock('../app', () => ({
  arrivals: { refresh: jest.fn() },
  scanner: { run: async () => undefined },
  fillNames: async () => undefined,
  isOnScreen: () => false,
}));

const tasks = new Map(jest.mocked(TaskManager.defineTask).mock.calls.map(([name, task]) => [name, task]));
const scan = () => (tasks.get('dsbl-photo-scan') as () => Promise<unknown>)();

test('the background scan does not finish before the areas are chosen again', async () => {
  let chosen = () => undefined as void;
  jest.mocked(arrivals.refresh).mockReturnValue(new Promise((resolve) => void (chosen = resolve)));
  let result: unknown = null;
  const running = scan().then((r) => void (result = r));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(result).toBeNull();
  chosen();
  await running;
  expect(result).toBe('success');
});

test('failing to choose areas does not fail the scan', async () => {
  jest.mocked(arrivals.refresh).mockRejectedValue(new Error('no permission'));
  expect(await scan()).toBe('success');
});
