import { SessionProvider } from '@org/crm-data-access-auth';
import {
  AcceptInvitationPage,
  LoginPage,
  RequireAuth,
} from '@org/crm-feature-auth';
import { DoctorsPage } from '@org/crm-feature-doctors';
import { ServicesPage } from '@org/crm-feature-services';
import { UsersPage } from '@org/crm-feature-users';
import {
  EditWorkPage,
  NewWorkPage,
  WorkDetailPage,
  WorksPage,
} from '@org/crm-feature-works';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { CrmLayout, HomePage, NotFoundPage } from './crm-layout';

export const routes = [
  { path: '/login', element: <LoginPage /> },
  { path: '/accept-invitation', element: <AcceptInvitationPage /> },
  {
    path: '/',
    element: (
      <RequireAuth>
        <CrmLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <HomePage /> },
      { path: 'works', element: <WorksPage /> },
      { path: 'works/new', element: <NewWorkPage /> },
      { path: 'works/:id', element: <WorkDetailPage /> },
      { path: 'works/:id/edit', element: <EditWorkPage /> },
      { path: 'services', element: <ServicesPage /> },
      { path: 'doctors', element: <DoctorsPage /> },
      {
        path: 'users',
        element: (
          <RequireAuth roles={['super_admin', 'manager']}>
            <UsersPage />
          </RequireAuth>
        ),
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
];

const router = createBrowserRouter(routes);

export function App() {
  return (
    <SessionProvider>
      <RouterProvider router={router} />
    </SessionProvider>
  );
}

export default App;
