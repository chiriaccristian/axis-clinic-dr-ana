import { baniToLei, leiToBani, wholeOrEmpty } from './lei-input';

describe('lei input', () => {
  it('reads lei with an optional comma or dot', () => {
    expect(leiToBani('1200')).toBe(120000);
    expect(leiToBani(' 1 200,5 ')).toBe(120050);
    expect(leiToBani('99.05')).toBe(9905);
    expect(leiToBani('')).toBeNull();
    expect(leiToBani('12,345')).toBeUndefined();
    expect(leiToBani('abc')).toBeUndefined();
  });

  it('writes bani back as lei', () => {
    expect(baniToLei(120000)).toBe('1200');
    expect(baniToLei(120005)).toBe('1200,05');
    expect(baniToLei(null)).toBe('');
  });

  it('reads optional whole numbers', () => {
    expect(wholeOrEmpty(' 30 ')).toBe(30);
    expect(wholeOrEmpty('')).toBeNull();
    expect(wholeOrEmpty('3,5')).toBeUndefined();
  });
});
