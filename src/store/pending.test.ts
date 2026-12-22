import { expect, it } from 'vitest';
import { withPending } from './pending';

const anna = { id: 'a', name: 'Anna', avatar: 'cat' };
const leo = { id: 'b', name: 'Leo', avatar: 'dog' };

it('shows the latest of several changes, only for that player', () => {
  const changes = [
    { kind: 'changed', id: 'a', details: { avatar: 'fox' } },
    { kind: 'changed', id: 'a', details: { avatar: 'owl' } },
  ] as const;
  expect(withPending([anna, leo], changes)).toEqual([{ ...anna, avatar: 'owl' }, leo]);
});

it('hides what is being deleted', () => {
  expect(withPending([anna, leo], [{ kind: 'deleted', id: 'a' }])).toEqual([leo]);
});

it('leaves everything else as it is', () => {
  expect(withPending([anna, leo], [])[0]).toBe(anna);
});
