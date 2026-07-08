export type RecapWindow = {
  date: string;
  timezone: string;
  startTimestamp: number;
  endTimestamp: number;
  startIso: string;
  endIso: string;
};

type DateParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function todayInTimezone(timezone: string, now = new Date()): string {
  const parts = getZonedDateParts(now, timezone);
  return formatDate(parts.year, parts.month, parts.day);
}

export function getTodayRecapWindow(timezone: string, now = new Date()): RecapWindow {
  const today = getZonedDateParts(now, timezone);
  return getRecapWindowForDate(timezone, today.year, today.month, today.day);
}

export function getRecapWindowForDate(
  timezone: string,
  year: number,
  month: number,
  day: number,
): RecapWindow {
  const nextDay = addUtcDays(year, month, day, 1);
  const startTimestamp = zonedTimeToUtcTimestamp(timezone, {
    year,
    month,
    day,
    hour: 0,
    minute: 0,
    second: 0,
  });
  const endTimestamp = zonedTimeToUtcTimestamp(timezone, {
    year: nextDay.year,
    month: nextDay.month,
    day: nextDay.day,
    hour: 0,
    minute: 0,
    second: 0,
  });

  return {
    date: formatDate(year, month, day),
    timezone,
    startTimestamp,
    endTimestamp,
    startIso: new Date(startTimestamp * 1000).toISOString(),
    endIso: new Date(endTimestamp * 1000).toISOString(),
  };
}

export function isPastDailyRecapTime(
  dailyRecapTime: string,
  timezone: string,
  now = new Date(),
): boolean {
  const [hourRaw, minuteRaw] = dailyRecapTime.split(":");
  const targetHour = Number(hourRaw);
  const targetMinute = Number(minuteRaw ?? "0");

  if (!Number.isFinite(targetHour) || !Number.isFinite(targetMinute)) {
    return false;
  }

  const targetMinutes = targetHour * 60 + targetMinute;
  const parts = getZonedDateParts(now, timezone);

  return parts.hour * 60 + parts.minute >= targetMinutes;
}

function zonedTimeToUtcTimestamp(timezone: string, desired: DateParts): number {
  const desiredUtcMs = asUtcMs(desired);
  let utcMs = desiredUtcMs;

  for (let iteration = 0; iteration < 3; iteration += 1) {
    const actual = getZonedDateParts(new Date(utcMs), timezone);
    const actualUtcMs = asUtcMs(actual);
    const diff = desiredUtcMs - actualUtcMs;

    if (diff === 0) {
      break;
    }

    utcMs += diff;
  }

  return Math.floor(utcMs / 1000);
}

function getZonedDateParts(date: Date, timezone: string): DateParts {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  return {
    year: readPart(parts, "year"),
    month: readPart(parts, "month"),
    day: readPart(parts, "day"),
    hour: readPart(parts, "hour"),
    minute: readPart(parts, "minute"),
    second: readPart(parts, "second"),
  };
}

function readPart(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): number {
  return Number(parts.find((part) => part.type === type)?.value ?? "0");
}

function addUtcDays(year: number, month: number, day: number, days: number): DateParts {
  const date = new Date(Date.UTC(year, month - 1, day + days, 0, 0, 0));

  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: 0,
    minute: 0,
    second: 0,
  };
}

function asUtcMs(parts: DateParts): number {
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function formatDate(year: number, month: number, day: number): string {
  return [year, month, day].map((part, index) => String(part).padStart(index === 0 ? 4 : 2, "0")).join("-");
}
