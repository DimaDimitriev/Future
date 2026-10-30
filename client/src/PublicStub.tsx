// Временная заглушка публичной страницы (полноценная форма — этап 5).
export default function PublicStub() {
  let data: { title?: string; description?: string } = {};
  try {
    data = JSON.parse(document.getElementById('__FORM__')?.textContent ?? '{}');
  } catch { /* ignore */ }
  return (
    <main className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-xl font-semibold">{data.title}</h1>
      {data.description && <p className="mt-2 whitespace-pre-line text-slate-600">{data.description}</p>}
      <p className="mt-6 rounded-md bg-slate-100 px-3 py-2 text-sm text-slate-600">
        Публичная страница формы появится на следующем этапе.
      </p>
    </main>
  );
}