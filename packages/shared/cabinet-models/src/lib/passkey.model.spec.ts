import { PASSKEY_NAME_MAX, parsePasskeyName } from './passkey.model.js';

describe('parsePasskeyName', () => {
  it('keeps a trimmed name', () => {
    expect(parsePasskeyName({ name: '  Telefon  ' })).toEqual({
      ok: true,
      value: 'Telefon',
    });
  });

  it('refuses an empty, missing or too long name', () => {
    for (const input of [
      { name: '   ' },
      {},
      null,
      { name: 3 },
      { name: 'x'.repeat(PASSKEY_NAME_MAX + 1) },
    ]) {
      expect(parsePasskeyName(input)).toEqual({
        ok: false,
        code: 'invalid_name',
      });
    }
  });
});
