import { SessionProvider } from '@org/cabinet-app-data-access';
import { LoginPage, RequireAuth } from '@org/cabinet-app-feature-auth';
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
      {
        path: 'patients',
        element: <PlaceholderPage title="page.patients.title" />,
      },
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
