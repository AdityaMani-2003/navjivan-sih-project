import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";
import timezone from "dayjs/plugin/timezone.js";

dayjs.extend(utc);
dayjs.extend(timezone);

const DEFAULT_TIMEZONE = "Asia/Kolkata";

/**
 * Returns the start of the day in UTC for a given date in the user's timezone.
 * Defaults to Asia/Kolkata.
 */
export const getUserDayStartUtc = (date = new Date(), userTimezone = DEFAULT_TIMEZONE) => {
  const tz = userTimezone || DEFAULT_TIMEZONE;
  return dayjs(date).tz(tz).startOf("day").utc().toDate();
};

/**
 * Returns the end of the day in UTC for a given date in the user's timezone.
 */
export const getUserDayEndUtc = (date = new Date(), userTimezone = DEFAULT_TIMEZONE) => {
  const tz = userTimezone || DEFAULT_TIMEZONE;
  return dayjs(date).tz(tz).endOf("day").utc().toDate();
};

/**
 * Returns true if two dates belong to the same day in the given timezone.
 */
export const isSameUserDay = (date1, date2, userTimezone = DEFAULT_TIMEZONE) => {
  if (!date1 || !date2) return false;
  const tz = userTimezone || DEFAULT_TIMEZONE;
  return dayjs(date1).tz(tz).isSame(dayjs(date2).tz(tz), "day");
};

/**
 * Formats a date string YYYY-MM-DD in the user's timezone.
 */
export const getUserDateString = (date = new Date(), userTimezone = DEFAULT_TIMEZONE) => {
  const tz = userTimezone || DEFAULT_TIMEZONE;
  return dayjs(date).tz(tz).format("YYYY-MM-DD");
};

export default {
  getUserDayStartUtc,
  getUserDayEndUtc,
  isSameUserDay,
  getUserDateString,
  DEFAULT_TIMEZONE,
};
