import { randomBytes } from 'node:crypto';
import { ConsentCrypto } from './consent-crypto';

describe('ConsentCrypto', () => {
  const crypto = new ConsentCrypto(randomBytes(32));

  it('round-trips text without it showing in the stored form', () => {
    const stored = crypto.seal('semnătură', 'tenant:user');
    expect(stored.startsWith('v1.')).toBe(true);
    expect(stored).not.toContain('semn');
    expect(crypto.open(stored, 'tenant:user')).toBe('semnătură');
  });

  it('refuses another binding, another key or a broken blob', () => {
    const stored = crypto.seal('x', 'a');
    expect(() => crypto.open(stored, 'b')).toThrow();
    expect(() =>
      new ConsentCrypto(randomBytes(32)).open(stored, 'a'),
    ).toThrow();
    expect(() => crypto.open('v2.a.b.c', 'a')).toThrow('Unknown');
    expect(() => crypto.open('v1.a', 'a')).toThrow('Unknown');
  });
});
