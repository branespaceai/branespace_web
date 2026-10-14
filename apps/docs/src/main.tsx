import { Route, Router } from '@solidjs/router';
import { render } from 'solid-js/web';
import { DocsPage } from './DocsPage';
import { initTheme } from './lib/theme';
import { NotFoundPage } from './pages/NotFoundPage';
import './styles.css';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element.');

initTheme();

render(
  () => (
    <Router>
      <Route path="/" component={DocsPage} />
      <Route path="/:slug" component={DocsPage} />
      <Route path="*" component={NotFoundPage} />
    </Router>
  ),
  root,
);
