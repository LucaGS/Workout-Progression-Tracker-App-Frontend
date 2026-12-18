export const nowIsoString = () => new Date().toISOString();

export const formatDate = (value) => {
  if (!value) return '–';
  const date = new Date(value);
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
};

export const formatDateTime = (value) => {
  if (!value) return '–';
  const date = new Date(value);
  return `${formatDate(value)} ${date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
};

// "Dienstag, 16. Dez."
export const formatDayHeading = (value) => {
  if (!value) return 'Ohne Datum';
  const date = new Date(value);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
};

// "16.12."
export const formatDayShort = (value) => {
  if (!value) return '–';
  const date = new Date(value);
  return date.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
};

export const formatTime = (value) => {
  if (!value) return '';
  return new Date(value).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
};

// 57.5 -> "57,5", 60 -> "60"
export const formatKg = (value) => {
  const n = Number(value) || 0;
  return Number.isInteger(n) ? String(n) : (Math.round(n * 10) / 10).toString().replace('.', ',');
};

// 12345.6 -> "12.346"
export const formatNumber = (value) =>
  String(Math.round(Number(value) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

// Signed change: "+2,5", "−5", "±0"
export const formatSigned = (value, format = formatKg) => {
  const n = Number(value) || 0;
  if (n === 0) return '±0';
  return `${n > 0 ? '+' : '−'}${format(Math.abs(n))}`;
};
