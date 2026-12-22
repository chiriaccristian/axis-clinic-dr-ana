import { describeError } from './describe-error';

describe('describeError', () => {
  it('joins the first line of an error and its causes, with codes', () => {
    const cause = Object.assign(new Error('connect refused'), {
      code: 'ECONNREFUSED',
    });
    const err = new Error('Failed query: select\nparams: secret', { cause });

    expect(describeError(err)).toBe(
      'Failed query: select <- ECONNREFUSED: connect refused',
    );
  });

  it('falls back to the error name when the message is empty', () => {
    expect(describeError(new TypeError(''))).toBe('TypeError');
  });

  it('stringifies values that are not errors', () => {
    expect(describeError('plain')).toBe('plain');
  });
});
