import { useCallback, useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useParams,
} from 'react-router-dom';
import { aestheticsProcedurePath, paths } from '../content/site-content';
import { ClinicDesign } from './clinic-design';
import { AboutPage } from './pages/about-page';
import { ContactPage } from './pages/contact-page';
import { HomePage } from './pages/home-page';
import { LegalPage } from './pages/legal-page';
import { ProcedurePage } from './pages/procedure-page';
import { NotFoundPage } from './pages/not-found-page';
import { SurgeryPage } from './pages/surgery-page';
import { SurgeryServicePage } from './pages/surgery-service-page';
import { CookieConsent } from './cookie-consent';
import { PromoModal } from './promo-modal';

/** Old procedure links (/proceduri/:slug). The server answers them with a 301. */
function LegacyProcedureRedirect() {
  const { slug = '' } = useParams();
  return <Navigate to={aestheticsProcedurePath(slug)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path={paths.home} element={<HomePage />} />
      <Route path={paths.aesthetics} element={<ClinicDesign />} />
      <Route path={`${paths.aesthetics}/:slug`} element={<ProcedurePage />} />
      <Route path={paths.surgery} element={<SurgeryPage />} />
      <Route path={`${paths.surgery}/:slug`} element={<SurgeryServicePage />} />
      <Route path={paths.about} element={<AboutPage />} />
      <Route path={paths.contact} element={<ContactPage />} />
      <Route path="/proceduri/:slug" element={<LegacyProcedureRedirect />} />
      <Route
        path="/politica-de-confidentialitate"
        element={<LegalPage type="privacy" />}
      />
      <Route path="/termeni-si-conditii" element={<LegalPage type="terms" />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export function App() {
  // The promo waits for the cookie banner so the two never overlap.
  const [consentSettled, setConsentSettled] = useState(false);
  const handleConsentSettled = useCallback(() => setConsentSettled(true), []);

  return (
    <BrowserRouter>
      <AppRoutes />
      <PromoModal ready={consentSettled} />
      <CookieConsent onSettled={handleConsentSettled} />
    </BrowserRouter>
  );
}

export default App;
