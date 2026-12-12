import { Route, Router } from '@solidjs/router';
import { lazy } from 'solid-js';
import { render } from 'solid-js/web';
import { AppLayout } from './components/AppLayout';
import { AccountPage } from './pages/AccountPage';
import { DocsBridgePage } from './pages/DocsBridgePage';
import { GetStartedPage } from './pages/GetStartedPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PluginsPage } from './pages/PluginsPage';
import { PublishPage } from './pages/PublishPage';
import { PublisherPage } from './pages/PublisherPage';
import './styles.css';

const PluginDetailPage = lazy(() => import('./pages/PluginDetailPage'));

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element.');

render(
  () => (
    <Router root={AppLayout}>
      <Route path="/" component={PluginsPage} />
      <Route path="/docs" component={DocsBridgePage} />
      <Route path="/get-started" component={GetStartedPage} />
      <Route path="/plugins" component={PluginsPage} />
      <Route path="/plugins/:slug" component={PluginDetailPage} />
      <Route path="/publishers/:slug" component={PublisherPage} />
      <Route path="/publish" component={PublishPage} />
      <Route path="/account" component={AccountPage} />
      <Route path="*" component={NotFoundPage} />
    </Router>
  ),
  root,
);
