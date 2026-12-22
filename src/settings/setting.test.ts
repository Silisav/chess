import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSetting } from './setting';

const make = () => createSetting('fruit', ['apple', 'pear'], () => 'apple');

function stubStorage(saved: Record<string, string>) {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved[key] ?? null,
    setItem: (key: string, value: string) => {
      saved[key] = value;
    },
  });
  return saved;
}

afterEach(() => vi.unstubAllGlobals());

describe('createSetting', () => {
  it('loads a saved value and saves changes', () => {
    const saved = stubStorage({ 'chess.fruit': 'pear' });
    const setting = make();
    expect(setting.get()).toBe('pear');
    setting.set('apple');
    expect(saved['chess.fruit']).toBe('apple');
    expect(make().get()).toBe('apple');
  });

  it('ignores a saved value it does not know', () => {
    stubStorage({ 'chess.fruit': 'spanner' });
    expect(make().get()).toBe('apple');
  });

  it('keeps working and notifies listeners when storage is blocked', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked });
    const setting = make();
    const listener = vi.fn();
    setting.subscribe(listener);
    setting.set('pear');
    expect(setting.get()).toBe('pear');
    expect(listener).toHaveBeenCalledOnce();
  });

  it('follows a player without changing the choice of the device', () => {
    const saved = stubStorage({ 'chess.fruit': 'apple' });
    const setting = make();
    const save = vi.fn();
    setting.follow('pear', save);
    expect(setting.get()).toBe('pear');
    expect(save).not.toHaveBeenCalled();
    setting.set('apple');
    setting.set('pear');
    expect(save).toHaveBeenLastCalledWith('pear');
    expect(saved['chess.fruit']).toBe('apple');
    setting.unfollow();
    expect(setting.get()).toBe('apple');
  });

  it('keeps the last choice for the device too when it is shared', () => {
    const saved = stubStorage({ 'chess.fruit': 'apple' });
    const setting = createSetting('fruit', ['apple', 'pear'], () => 'apple', { shared: true });
    setting.follow('pear', vi.fn());
    // Only a choice counts, not who happens to be playing.
    expect(saved['chess.fruit']).toBe('apple');
    setting.set('pear');
    setting.unfollow();
    expect(setting.get()).toBe('pear');
    expect(saved['chess.fruit']).toBe('pear');
  });
});
