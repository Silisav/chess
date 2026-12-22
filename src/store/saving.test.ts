import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// The hook only passes on what is shown, so this reads it without a screen.
vi.mock('react', () => ({
  useSyncExternalStore: (_: unknown, read: () => unknown) => read(),
}));

import { useSaving, watched } from './saving';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(async () => {
  await vi.runAllTimersAsync();
  vi.useRealTimers();
});

const after = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

it('says nothing about something that is saved quickly', async () => {
  watched(after(50));
  await vi.advanceTimersByTimeAsync(5000);
  expect(useSaving()).toBeNull();
});

it('says so while something takes long, until all of it is saved', async () => {
  watched(after(3000));
  watched(after(4000));
  await vi.advanceTimersByTimeAsync(2000);
  expect(useSaving()).toBe('slow');
  await vi.advanceTimersByTimeAsync(1500);
  expect(useSaving()).toBe('slow');
  await vi.advanceTimersByTimeAsync(1000);
  expect(useSaving()).toBeNull();
});

it('says so for a while when something was not saved', async () => {
  const work = watched(Promise.reject(new Error('full')), { failure: true });
  await expect(work).rejects.toThrow('full');
  expect(useSaving()).toBe('failed');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(useSaving()).toBeNull();
});

it('leaves a failure to the screen that has its own message', async () => {
  await expect(watched(Promise.reject(new Error('full')))).rejects.toThrow('full');
  expect(useSaving()).toBeNull();
});
