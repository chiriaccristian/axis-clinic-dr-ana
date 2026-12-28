import { EMPTY_PRACTICE_PROFILE } from '@org/cabinet-models';
import { act, renderHook, waitFor } from '@testing-library/react';
import { jsonResponse } from '../test-utils';
import { catalogApi } from './catalog-api';
import { useDoctorName } from './practice-profile';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('useDoctorName', () => {
  it('reads the doctor name from the practice profile', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(200, {
        data: { ...EMPTY_PRACTICE_PROFILE, doctorName: ' Dr. Exemplu ' },
      }),
    );
    const { result } = renderHook(() => useDoctorName());

    expect(result.current).toBe('');
    await waitFor(() => expect(result.current).toBe('Dr. Exemplu'));
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('/api/settings/practice');
  });

  it('follows a save made elsewhere in the app', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, { data: EMPTY_PRACTICE_PROFILE }),
    );
    const { result } = renderHook(() => useDoctorName());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    const saved = { ...EMPTY_PRACTICE_PROFILE, doctorName: 'Dr. Nou' };
    fetchMock.mockResolvedValueOnce(jsonResponse(200, { data: saved }));
    await act(() => catalogApi.setPractice(saved));

    expect(result.current).toBe('Dr. Nou');
  });

  it('stays empty when the profile cannot be read, and stops after unmount', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse(500, { error: { code: 'internal', message: 'x' } }),
    );
    const { result, unmount } = renderHook(() => useDoctorName());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(result.current).toBe('');
    unmount();

    // An answer that arrives after unmount changes nothing.
    let answer: (r: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const second = renderHook(() => useDoctorName());
    second.unmount();
    answer(
      jsonResponse(200, {
        data: { ...EMPTY_PRACTICE_PROFILE, doctorName: 'Dr. Târziu' },
      }),
    );
    await Promise.resolve();
    expect(second.result.current).toBe('');
  });
});
