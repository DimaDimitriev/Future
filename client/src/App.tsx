import { ToastProvider } from './components/Toast';
import { Link, usePath } from './components/lib/router';
import { button } from './components/lib/ui';
import FormsList from './pages/FormsList';
import Builder from './pages/Builder';
import Responses from './pages/Responses';
import Analytics from './pages/Analytics';
import { ErrorBoundary } from './components/ErrorBoundary';

function NotFound() {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <p className="font-medium">Такой страницы нет</p>
      <Link to="/admin" className={button('secondary', 'mt-4')}>К списку форм</Link>
    </div>
  );
}

export default function App() {
  const path = usePath();
  const builder = /^\/admin\/forms\/([^/]+)\/?$/.exec(path);
  const responses = /^\/admin\/forms\/([^/]+)\/responses\/?$/.exec(path);
  const analytics = /^\/admin\/forms\/([^/]+)\/analytics\/?$/.exec(path);
  return (
    <ErrorBoundary>
    <ToastProvider>
      {analytics ? (
        <Analytics key={analytics[1]} id={decodeURIComponent(analytics[1])} />
      ) : responses ? (
        <Responses key={responses[1]} id={decodeURIComponent(responses[1])} />
      ) : builder ? (
        <Builder key={builder[1]} id={decodeURIComponent(builder[1])} />
      ) : path.replace(/\/$/, '') === '/admin' ? (
        <FormsList />
      ) : (
        <NotFound />
      )}
    </ToastProvider>
    </ErrorBoundary>
  );
}
