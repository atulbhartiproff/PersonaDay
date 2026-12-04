import * as SunCalc from "suncalc";

export const WEEKDAYS = [
  "SUN",
  "MON",
  "TUE",
  "WED",
  "THU",
  "FRI",
  "SAT",
];

export function addDays(date: Date, amount: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);
  return result;
}

export function normalizeDate(date: Date): Date {
  const result = new Date(date);
  result.setHours(12, 0, 0, 0);
  return result;
}

export function getDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function parseDateKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);

  return new Date(year, month - 1, day, 12);
}

export function getDayDifference(from: Date, to: Date): number {
  const a = Date.UTC(
    from.getFullYear(),
    from.getMonth(),
    from.getDate()
  );

  const b = Date.UTC(
    to.getFullYear(),
    to.getMonth(),
    to.getDate()
  );

  return Math.round((b - a) / 86400000);
}

export function getCalendarDay(date: Date) {
  const moon = SunCalc.getMoonIllumination(date);

  return {
    date,
    key: getDateKey(date),
    day: date.getDate(),
    weekday: WEEKDAYS[date.getDay()],
    month: date.getMonth() + 1,
    monthName: date.toLocaleString("en-US", {
      month: "long",
    }),
    year: date.getFullYear(),
    isSunday: date.getDay() === 0,
    moonPhase: moon.phase,
    moonIllumination: moon.fraction,
  };
}

export type CalendarDay = ReturnType<typeof getCalendarDay>;
