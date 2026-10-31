// CSV для Excel: UTF-8 с BOM, разделитель «;» (так русская локаль Excel открывает файл по столбцам).

const NUMERIC_LIKE = /^[+-]?[\d\s().,-]+$/; // числа и телефоны не трогаем

/** Экранирование ячейки + защита от формул (CSV injection): опасное начало получает префикс «'». */
export function csvCell(value: string): string {
  let v = value;
  if (/^[=+\-@\t\r]/.test(v) && !NUMERIC_LIKE.test(v)) v = `'${v}`;
  return /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function toCsv(rows: string[][]): string {
  return '\uFEFF' + rows.map((r) => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
