import { parseAllowedUsers } from './allowed-users';

describe('parseAllowedUsers', () => {
  it('reads roles and lowercase addresses', () => {
    expect(
      parseAllowedUsers(
        ' owner:Doctor@Example.com , admin:asistent@example.com',
      ),
    ).toEqual([
      { role: 'owner', email: 'doctor@example.com' },
      { role: 'admin', email: 'asistent@example.com' },
    ]);
  });

  it('is empty when nothing is set', () => {
    expect(parseAllowedUsers(undefined)).toEqual([]);
    expect(parseAllowedUsers('  ')).toEqual([]);
  });

  it.each([
    'doctor@example.com',
    'boss:doctor@example.com',
    'owner:not-an-email',
    'owner:a@b.ro:extra',
  ])('refuses %s', (value) => {
    expect(() => parseAllowedUsers(value)).toThrow('CABINET_USERS');
  });
});
