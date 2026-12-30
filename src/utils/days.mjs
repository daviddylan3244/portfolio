// The days of the site begin and end at midnight in Boston. The server uses this file too.
const ZONE = 'America/New_York';
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
const HOUR = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', hourCycle: 'h23' });
const DAY_MS = 24 * 60 * 60 * 1000;

export const dayOf = (at) => DAY.format(at); // 2026-12-29
export const hourOf = (at) => Number(HOUR.format(at));
export const monthOf = (at) => dayOf(at).slice(0, 7);
export const daysAfter = (day, days) => new Date(Date.parse(day) + days * DAY_MS).toISOString().slice(0, 10);

// Every day from the first to the last one.
export const daysFrom = (first, last) => {
  const days = [];
  for (let day = first; day <= last; day = daysAfter(day, 1)) days.push(day);
  return days;
};

// The month of a day and those before it, twelve in all.
export const yearTo = (day) => {
  const [year, month] = day.split('-').map(Number);
  return Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(year, month - 12 + i)).toISOString().slice(0, 7));
};

// For people: "2:14 PM", "Dec 29", "Tue", "Dec"
const CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' });
const DATE = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' });
const MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short' });
export const clockOf = (at) => CLOCK.format(at);
export const dateOf = (day) => DATE.format(Date.parse(day));
export const weekdayOf = (day) => WEEKDAY.format(Date.parse(day));
export const monthName = (month) => MONTH.format(Date.parse(month));
