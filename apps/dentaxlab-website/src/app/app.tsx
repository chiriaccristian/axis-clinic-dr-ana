import { Demo } from './sections/demo';
import { Features } from './sections/features';
import { GettingStarted } from './sections/getting-started';
import { Hero } from './sections/hero';
import { MobileFirst } from './sections/mobile-first';
import { Roles } from './sections/roles';
import { SiteFooter } from './sections/site-footer';
import { SiteHeader } from './sections/site-header';
import { WorkFlow } from './sections/work-flow';

/** dentaxlab.ro: a single, pre-rendered presentation page. */
export function App() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <WorkFlow />
        <Features />
        <Roles />
        <MobileFirst />
        <GettingStarted />
        <Demo />
      </main>
      <SiteFooter />
    </>
  );
}

export default App;
