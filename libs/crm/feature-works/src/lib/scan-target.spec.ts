import { workIdFromScan } from './scan-target';

const id = '0b6f3c2e-1d2a-4c5b-9e8f-7a6b5c4d3e2f';

describe('workIdFromScan', () => {
  it('reads the work id from a label URL', () => {
    expect(workIdFromScan(`https://crm.example.test/works/${id}`)).toBe(id);
    expect(
      workIdFromScan(` http://localhost:4300/works/${id.toUpperCase()}/ `),
    ).toBe(id);
  });

  it('accepts a bare work id', () => {
    expect(workIdFromScan(id)).toBe(id);
  });

  it('refuses anything that is not a work label', () => {
    expect(workIdFromScan('hello')).toBeNull();
    expect(
      workIdFromScan(`https://crm.example.test/works/${id}/edit`),
    ).toBeNull();
    expect(workIdFromScan(`https://crm.example.test/users/${id}`)).toBeNull();
    expect(workIdFromScan(`javascript:alert(1)//works/${id}`)).toBeNull();
    expect(workIdFromScan('https://crm.example.test/works/new')).toBeNull();
  });
});
