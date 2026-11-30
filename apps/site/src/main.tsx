import { Route, Router } from '@solidjs/router';
import { render } from 'solid-js/web';
import { AppLayout } from './components/AppLayout';
import { EnterprisePage } from './pages/EnterprisePage';
import { GetStartedPage } from './pages/GetStartedPage';
import { HomePage } from './pages/HomePage';
import { ShowcasesPage } from './pages/ShowcasesPage';
import { NotFoundPage } from './NotFoundPage';
import { initTheme } from './lib/theme';
import './styles.css';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element.');

initTheme();

render(
  () => (
    <Router root={AppLayout}>
      <Route path="/" component={() => <HomePage />} />
      <Route path="/showcases" component={ShowcasesPage} />
      <Route path="/get-started" component={GetStartedPage} />
      <Route path="/enterprise" component={EnterprisePage} />
      <Route path="*" component={NotFoundPage} />
    </Router>
  ),
  root,
);
