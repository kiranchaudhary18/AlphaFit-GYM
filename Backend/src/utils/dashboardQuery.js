const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CURRENCY_PATTERN = /^[A-Z]{3}$/;

const parseDate = (value, field, endOfDay = false) => {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    return { error: `${field} must use YYYY-MM-DD format.` };
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    return { error: `${field} must be a valid calendar date.` };
  }
  if (endOfDay) parsed.setUTCDate(parsed.getUTCDate() + 1);
  return { value: parsed };
};

export const getDashboardQuery = (query, { defaultDays = 30 } = {}) => {
  const now = new Date();
  let from = new Date(now.getTime() - defaultDays * DAY_MS);
  let to = now;

  if (query.from !== undefined) {
    const parsedFrom = parseDate(query.from, 'from');
    if (parsedFrom.error) return parsedFrom;
    from = parsedFrom.value;
  }
  if (query.to !== undefined) {
    const parsedTo = parseDate(query.to, 'to', true);
    if (parsedTo.error) return parsedTo;
    to = parsedTo.value;
  }
  if (from >= to) return { error: 'from must be earlier than to.' };
  if (to.getTime() - from.getTime() > 5 * 366 * DAY_MS) {
    return { error: 'Date range cannot exceed five years.' };
  }

  const currency = query.currency === undefined ? 'INR' : String(query.currency).toUpperCase();
  if (!CURRENCY_PATTERN.test(currency)) {
    return { error: 'currency must be a valid three-letter currency code.' };
  }

  const page = Number(query.page || 1);
  const limit = Number(query.limit || 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    return { error: 'page must be positive and limit must be between 1 and 100.' };
  }

  return { from, to, currency, page, limit };
};

export const dateRangeMatch = (field, from, to) => ({
  [field]: { $gte: from, $lt: to },
});

export const isoDate = (date) => date.toISOString();
