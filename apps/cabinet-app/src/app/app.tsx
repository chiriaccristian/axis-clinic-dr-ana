import { SessionProvider } from '@org/cabinet-app-data-access';
import { AgendaPage } from '@org/cabinet-app-feature-agenda';
import { LoginPage, RequireAuth } from '@org/cabinet-app-feature-auth';
import {
  ConsentFillPage,
  ConsentPdfPage,
} from '@org/cabinet-app-feature-consents';
import { MoneyPage, ReportPage } from '@org/cabinet-app-feature-money';
import {
  EditPatientPage,
  NewPatientPage,
  PatientDetailPage,
  PatientsPage,
} from '@org/cabinet-app-feature-patients';
import { SettingsPage } from '@org/cabinet-app-feature-settings';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { CabinetLayout, NotFoundPage } from './cabinet-layout';

export const routes = [
  { path: '/login', element: <LoginPage /> },
  {
    // Full screen, without the menu: the tablet goes to the patient.
    path: '/consents/:id',
    element: (
      <RequireAuth>
        <ConsentFillPage />
      </RequireAuth>
    ),
  },
  {
    // A signed PDF inside the app, with Închide (no new tab to get lost in).
    path: '/consents/:id/pdf',
    element: (
      <RequireAuth>
        <ConsentPdfPage />
      </RequireAuth>
    ),
  },
  {
    path: '/',
    element: (
      <RequireAuth>
        <CabinetLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <AgendaPage /> },
      { path: 'patients', element: <PatientsPage /> },
      { path: 'patients/new', element: <NewPatientPage /> },
      { path: 'patients/:id', element: <PatientDetailPage /> },
      { path: 'patients/:id/edit', element: <EditPatientPage /> },
      { path: 'money', element: <MoneyPage /> },
      { path: 'money/report', element: <ReportPage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

export function App() {
  return (
    <SessionProvider>
      <RouterProvider router={createBrowserRouter(routes)} />
    </SessionProvider>
  );
}

export default App;
