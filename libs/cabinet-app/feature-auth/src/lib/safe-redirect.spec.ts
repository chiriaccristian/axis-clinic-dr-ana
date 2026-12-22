import { safeRedirect } from './safe-redirect';

describe('safeRedirect', () => {
  it.each([
    [undefined, '/'],
    [42, '/'],
    ['https://evil.example', '/'],
    ['//evil.example', '/'],
    ['/login', '/'],
    ['/login?x=1', '/'],
    ['/patients?q=1', '/patients?q=1'],
  ])('%s → %s', (from, expected) => {
    expect(safeRedirect(from)).toBe(expected);
  });
});
