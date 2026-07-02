// Port of upstream/src/ezdxf/tools/juliandate.py
// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// PORT: Python `datetime` (naive, no timezone) maps to a JS `Date`. To keep the
// calendar arithmetic free of local-timezone drift, dates are read and built in
// UTC (getUTC*/Date.UTC). Callers must therefore construct input dates with
// `Date.UTC(...)` for the year/month/day/... fields to line up with upstream.

const floor = Math.floor;

function frac(n: number): number {
  return n - floor(n);
}

class JulianDate {
  readonly date: Date;
  readonly result: number;

  constructor(date: Date) {
    this.date = date;
    this.result = this.julianDate() + this.fractionalDay();
  }

  fractionalDay(): number {
    const seconds =
      this.date.getUTCHours() * 3600.0 +
      this.date.getUTCMinutes() * 60.0 +
      this.date.getUTCSeconds();
    return seconds / 86400.0;
  }

  julianDate(): number {
    // getUTCMonth() is 0-based; upstream uses the 1-based calendar month.
    const y = this.date.getUTCFullYear() + (this.date.getUTCMonth() + 1 - 2.85) / 12.0;
    const A = floor(367.0 * y) - 1.75 * floor(y) + this.date.getUTCDate();
    const B = floor(A) - 0.75 * floor(y / 100.0);
    return floor(B) + 1721115.0;
  }
}

class CalendarDate {
  readonly jdate: number;
  readonly result: Date;

  constructor(jdate: number) {
    this.jdate = jdate;
    const [year, month, day] = this.getDate();
    const [hour, minute, second] = frac2time(this.jdate);
    this.result = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  }

  getDate(): [number, number, number] {
    const Z = floor(this.jdate);

    let A: number;
    if (Z < 2299161) {
      A = Z; // julian calendar
    } else {
      const g = floor((Z - 1867216.25) / 36524.25); // gregorian calendar
      A = Z + 1 + g - floor(g / 4.0);
    }

    const B = A + 1524.0;
    const C = floor((B - 122.1) / 365.25);
    const D = floor(365.25 * C);
    const E = floor((B - D) / 30.6001);

    const day = B - D - floor(30.6001 * E);
    const month = E < 14 ? E - 1 : E - 13;
    const year = month > 2 ? C - 4716 : C - 4715;
    return [Math.trunc(year), Math.trunc(month), Math.trunc(day)];
  }
}

function frac2time(jdate: number): [number, number, number] {
  let seconds = Math.trunc(frac(jdate) * 86400.0);
  const hour = Math.trunc(seconds / 3600);
  seconds = seconds % 3600;
  const minute = Math.trunc(seconds / 60);
  const second = seconds % 60;
  return [hour, minute, second];
}

export function juliandate(date: Date): number {
  return new JulianDate(date).result;
}

export function calendardate(jdate: number): Date {
  return new CalendarDate(jdate).result;
}
