import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State { failed: boolean }

/** Последний рубеж: вместо белого экрана при неожиданной ошибке показываем понятное сообщение. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-lg font-semibold">Что-то пошло не так</p>
        <p className="mt-2 text-sm text-slate-600">
          Страница завершилась с ошибкой. Данные не потеряны: всё, что вы сохранили, на месте.
        </p>
        <button
          className="mt-5 inline-flex items-center justify-center rounded-md bg-teal-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-800"
          onClick={() => window.location.reload()}
        >
          Обновить страницу
        </button>
      </div>
    );
  }
}
