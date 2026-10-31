// Серверные страницы для публичной части: не зависят от сборки клиента.

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

type Unavailable = 'closed' | 'unavailable' | 'not_found';

export function renderUnavailablePage(state: Unavailable, title?: string): string {
  const content = {
    closed: {
      icon: '🔒',
      h1: 'Приём откликов завершён',
      p: `${title ? `Форма «${esc(title)}» больше` : 'Эта форма больше'} не принимает ответы. ` +
         'Если вы считаете, что это ошибка, свяжитесь с организатором.'
    },
    unavailable: {
      icon: '⏸️',
      h1: 'Форма недоступна',
      p: 'Сейчас эта форма не принимает отклики. Попробуйте открыть ссылку позже или уточните её у организатора.'
    },
    not_found: {
      icon: '🔍',
      h1: 'Форма не найдена',
      p: 'Проверьте ссылку: возможно, в ней опечатка или форма была удалена.'
    }
  }[state];

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${content.h1}</title>
<style>
  :root { --bg:#f8fafc; --card:#fff; --text:#0f172a; --muted:#64748b; --border:#e2e8f0; color-scheme: light dark; }
  @media (prefers-color-scheme: dark) { :root { --bg:#0f172a; --card:#1e293b; --text:#f1f5f9; --muted:#94a3b8; --border:#334155; } }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; padding:16px;
         background:var(--bg); color:var(--text); font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; }
  main { max-width:440px; width:100%; text-align:center; background:var(--card); border:1px solid var(--border);
         border-radius:16px; padding:40px 28px; }
  .icon { font-size:40px; line-height:1; }
  h1 { margin:16px 0 8px; font-size:22px; }
  p { margin:0; color:var(--muted); line-height:1.5; }
</style>
</head>
<body>
<main>
  <div class="icon" aria-hidden="true">${content.icon}</div>
  <h1>${content.h1}</h1>
  <p>${content.p}</p>
</main>
</body>
</html>`;
}

/** Встраивает данные формы в собранный index.html клиента (одним запросом, без мигания загрузки). */
export function injectFormData(html: string, payload: { title: string }): string {
  const json = JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  const script = `<script id="__FORM__" type="application/json">${json}</script>`;
  return html
    .replace(/<title>.*?<\/title>/, () => `<title>${esc(payload.title)}</title>`)
    .replace('</head>', () => `${script}</head>`); // функция: в JSON могут встретиться "$&" и т.п.
}
