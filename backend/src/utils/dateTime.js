const formatterCache = new Map();

function getFormatter(timezone = 'UTC') {
  const key = timezone || 'UTC';
  if (!formatterCache.has(key)) {
    try {
      formatterCache.set(key, new Intl.DateTimeFormat('en-US', {
        timeZone: key, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      }));
    } catch {
      formatterCache.set(key, new Intl.DateTimeFormat('en-US', {
        timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
      }));
    }
  }
  return formatterCache.get(key);
}

export function getDateTimePartsInTimezone(value = new Date(), timezone = 'UTC') {
  const date = new Date(value);
  const parts = Object.fromEntries(getFormatter(timezone).formatToParts(date).map((part) => [part.type, part.value]));
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
  };
}

export function getDateKeyInTimezone(value = new Date(), timezone = 'UTC') {
  const p = getDateTimePartsInTimezone(value, timezone);
  return [String(p.year).padStart(4, '0'), String(p.month).padStart(2, '0'), String(p.day).padStart(2, '0')].join('-');
}

export function addDaysToDateKey(dateKey, days) {
  const [year, month, day] = String(dateKey).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function timezoneOffsetAt(epochMs, timezone) {
  const p = getDateTimePartsInTimezone(new Date(epochMs), timezone);
  const localAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return localAsUtc - Math.floor(epochMs / 1000) * 1000;
}

export function dateAtLocalTimeInTimezone(dateOrKey, hour = 0, minute = 0, timezone = 'UTC') {
  const dateKey = typeof dateOrKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateOrKey)
    ? dateOrKey
    : getDateKeyInTimezone(dateOrKey, timezone);
  const [year, month, day] = dateKey.split('-').map(Number);
  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let guess = wallClockAsUtc;
  for (let i = 0; i < 6; i += 1) {
    const next = wallClockAsUtc - timezoneOffsetAt(guess, timezone);
    if (next === guess) break;
    guess = next;
  }
  return new Date(guess);
}

function getCalendarDateKey(value, timezone) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : getDateKeyInTimezone(value, timezone);
}

export function startOfDayInTimezone(value = new Date(), timezone = 'UTC') {
  return dateAtLocalTimeInTimezone(getCalendarDateKey(value, timezone), 0, 0, timezone);
}

export function endOfDayInTimezone(value = new Date(), timezone = 'UTC') {
  const currentKey = getCalendarDateKey(value, timezone);
  const nextDayStart = dateAtLocalTimeInTimezone(addDaysToDateKey(currentKey, 1), 0, 0, timezone);
  return new Date(nextDayStart.getTime() - 1);
}
