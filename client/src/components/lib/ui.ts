const base =
  'inline-flex items-center justify-center gap-1.5 rounded-md px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const kinds = {
  primary: 'bg-teal-700 text-white hover:bg-teal-800',
  secondary: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  quiet: 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
};

export const button = (kind: keyof typeof kinds = 'secondary', extra = '') => `${base} ${kinds[kind]} ${extra}`;

export const inputClass = (invalid = false) =>
  `w-full rounded-md border bg-white px-3 py-2 text-base sm:text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
    invalid
      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
      : 'border-slate-300 focus:border-teal-600 focus:ring-teal-600/20'
  }`;
