import { SessionProvider } from '@org/dentaxlab-app-data-access-auth';
import {
  AcceptInvitationPage,
  LoginPage,
  RequireAuth,
} from '@org/dentaxlab-app-feature-auth';
import { DoctorsPage } from '@org/dentaxlab-app-feature-doctors';
import { ServicesPage } from '@org/dentaxlab-app-feature-services';
import { UsersPage } from '@org/dentaxlab-app-feature-users';
import {
  EditWorkPage,
  NewWorkPage,
  WorkDetailPage,
  WorksPage,
} from '@org/dentaxlab-app-feature-works';
import {
  createBrowserRouter,
  Navigate,
  RouterProvider,
  useLocation,
} from 'react-router-dom';
import { CrmLayout, NotFoundPage } from './crm-layout';

/** The works list moved to the home page; old links keep their ?month= / ?lab=. */
function WorksListRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: '/', search }} replace />;
}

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
      { index: true, element: <WorksPage /> },
      { path: 'works', element: <WorksListRedirect /> },
      { path: 'works/new', element: <NewWorkPage /> },
      { path: 'works/:id', element: <WorkDetailPage /> },
      { path: 'works/:id/edit', element: <EditWorkPage /> },
      { path: 'services', element: <ServicesPage /> },
      { path: 'doctors', element: <DoctorsPage /> },
      // Open to every role: technicians see only their personalization there.
      { path: 'users', element: <UsersPage /> },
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
