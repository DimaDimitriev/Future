import { ToastProvider } from './components/Toast';
import { Link, usePath } from './components/lib/router';
import { button } from './components/lib/ui';
import FormsList from './pages/FormsList';
import Builder from './pages/Builder';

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
  return (
    <ToastProvider>
      {builder ? (
        <Builder key={builder[1]} id={decodeURIComponent(builder[1])} />
      ) : path.replace(/\/$/, '') === '/admin' ? (
        <FormsList />
      ) : (
        <NotFound />
      )}
    </ToastProvider>
  );
}