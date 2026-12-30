import { describe, expect, it } from 'vitest';
import { weakDevice } from '../../src/app/perf';

describe('light mode on old computers', () => {
  it('is on for a four-core laptop with 4 GB and for any two-core one', () => {
    expect(weakDevice(4, 4)).toBe(true);
    expect(weakDevice(2, 8)).toBe(true);
  });
  it('stays off for an ordinary computer', () => {
    expect(weakDevice(4, 8)).toBe(false);
    expect(weakDevice(8, 4)).toBe(false);
  });
});
