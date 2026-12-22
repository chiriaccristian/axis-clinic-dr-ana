import { SessionProvider } from '@org/cabinet-app-data-access';
import { LoginPage, RequireAuth } from '@org/cabinet-app-feature-auth';
import {
  EditPatientPage,
  NewPatientPage,
  PatientDetailPage,
  PatientsPage,
} from '@org/cabinet-app-feature-patients';
import { SettingsPage } from '@org/cabinet-app-feature-settings';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { CabinetLayout, NotFoundPage, PlaceholderPage } from './cabinet-layout';

export const routes = [
  { path: '/login', element: <LoginPage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <CabinetLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <PlaceholderPage title="page.agenda.title" /> },
      { path: 'patients', element: <PatientsPage /> },
      { path: 'patients/new', element: <NewPatientPage /> },
      { path: 'patients/:id', element: <PatientDetailPage /> },
      { path: 'patients/:id/edit', element: <EditPatientPage /> },
      { path: 'money', element: <PlaceholderPage title="page.money.title" /> },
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
