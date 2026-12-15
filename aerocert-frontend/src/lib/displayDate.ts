const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const parseDateValue = (value?: string | null): Date | null => {
  if (!value) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00.000Z`
    : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
};

const pad2 = (value: number): string => String(value).padStart(2, '0');

export const formatDisplayDate = (value?: string | null): string => {
  if (!value) return '–';
  const date = parseDateValue(value);
  if (!date) return value;

  const day = date.getUTCDate();
  const month = MONTH_LABELS[date.getUTCMonth()];
  const year = date.getUTCFullYear();
  return `${day} ${month} ${year}`;
};

export const formatDisplayDateTime = (value?: string | null): string => {
  if (!value) return '–';
  const date = parseDateValue(value);
  if (!date) return value;

  const dateLabel = formatDisplayDate(value);
  const hour = pad2(date.getUTCHours());
  const minute = pad2(date.getUTCMinutes());
  return `${dateLabel}, ${hour}:${minute} UTC`;
};

/** A moment, on the day and at the time where the person reading it is. */
export const formatLocalDateTime = (value?: string | null): string => {
  if (!value) return '–';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getDate()} ${MONTH_LABELS[date.getMonth()]} ${date.getFullYear()}, ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
};

const sameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** A moment in the app, at the time of the person reading it: "Today, 23:48", otherwise "9 Dec 2026, 23:48". */
export const formatMoment = (value?: string | null, now: Date = new Date()): string => {
  if (!value) return '–';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  return sameLocalDay(date, now) ? `Today, ${time}` : `${date.getDate()} ${MONTH_LABELS[date.getMonth()]} ${date.getFullYear()}, ${time}`;
};

/** The day of a moment, where the person reading it is: "9 Dec 2026". */
export const formatLocalDay = (value?: string | null): string => {
  if (!value) return '–';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getDate()} ${MONTH_LABELS[date.getMonth()]} ${date.getFullYear()}`;
};

/** The same moment inside a sentence: "due today, 23:48", "due 9 Dec 2026, 23:48". */
export const momentInSentence = (value?: string | null, now: Date = new Date()): string => {
  const moment = formatMoment(value, now);
  return moment.startsWith('Today, ') ? `today, ${moment.slice(7)}` : moment;
};

/** When a proof was recorded, as a sentence: "Recorded today, 23:48", "Recorded on 9 Dec 2026, 23:48". */
export const recordedSentence = (value?: string | null, now: Date = new Date()): string => {
  const moment = momentInSentence(value, now);
  return moment.startsWith('today, ') ? `Recorded ${moment}` : `Recorded on ${moment}`;
};
