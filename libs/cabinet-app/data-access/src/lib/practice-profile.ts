import type { PracticeProfile } from '@org/cabinet-models';
import { useEffect, useState } from 'react';
import { apiRequest } from './api-client';

type Listener = (profile: PracticeProfile) => void;
const listeners = new Set<Listener>();

/** Tells every mounted `useDoctorName` that the profile was saved. */
export function notifyPracticeSaved(profile: PracticeProfile): void {
  listeners.forEach((listener) => listener(profile));
}

/**
 * The doctor's name as it appears under the signature (Settings › Profil),
 * or '' while loading, when unset or when it can't be read. It follows
 * later saves without a reload.
 */
export function useDoctorName(): string {
  const [name, setName] = useState('');
  useEffect(() => {
    let active = true;
    const listener: Listener = (profile) => setName(profile.doctorName ?? '');
    listeners.add(listener);
    apiRequest<PracticeProfile>('/settings/practice')
      .then((profile) => {
        if (active) setName(profile.doctorName ?? '');
      })
      .catch(() => undefined);
    return () => {
      active = false;
      listeners.delete(listener);
    };
  }, []);
  return name.trim();
}
