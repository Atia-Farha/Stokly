/**
 * Small helpers shared by the JSON-backed services in lib/*-service.ts.
 * They mimic what a backend would do (filtering, paging, errors) so the
 * services keep the same request/response contract as the real API.
 */

/** Error shaped like an HTTP client error so existing `error.response.data.message` handling keeps working. */
export class DataError extends Error {
    response: { status: number; data: { message: string; [key: string]: unknown } };

    constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
        super(message);
        this.name = 'DataError';
        this.response = { status, data: { message, ...extra } };
    }
}

export function fail(status: number, message: string, extra?: Record<string, unknown>): never {
    throw new DataError(status, message, extra);
}

/** Short pause so loading states and optimistic UI behave as they would with a network. */
export const delay = (ms = 120 + Math.random() * 160) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const nowIso = () => new Date().toISOString();

/** Return copies so React state never shares object identity with the data tables. */
export const clone = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));

export function paginate<T>(rows: T[], page?: number | string, limit?: number | string, fallbackLimit = 10) {
    const size = Math.max(1, Number(limit) || fallbackLimit);
    const total = rows.length;
    const totalPages = Math.max(1, Math.ceil(total / size));
    const current = Math.min(Math.max(1, Number(page) || 1), totalPages);
    return {
        rows: rows.slice((current - 1) * size, current * size),
        total,
        page: current,
        limit: size,
        totalPages,
    };
}

export const matchesText = (term: string | undefined, ...values: unknown[]) => {
    const needle = term?.trim().toLowerCase();
    if (!needle) return true;
    return values.some((value) =>
        String(value ?? '')
            .toLowerCase()
            .includes(needle)
    );
};

export const inDateRange = (value: string | undefined, start?: string, end?: string) => {
    if (!value) return !start && !end;
    const time = Date.parse(value);
    if (start && time < Date.parse(start.length === 10 ? `${start}T00:00:00` : start)) return false;
    if (end && time > Date.parse(end.length === 10 ? `${end}T23:59:59.999` : end)) return false;
    return true;
};

export const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + (Number(pick(row)) || 0), 0);

export const round2 = (value: number) => Math.round(value * 100) / 100;

const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

export interface Period {
    start: Date;
    end: Date;
    label: string;
}

/** Resolve the period names used across the UI (dashboard, POS, reports) into a date range. */
export function resolvePeriod(period?: string, startDate?: string, endDate?: string): Period {
    const now = new Date();
    const today = startOfDay(now);
    const daysAgo = (days: number) => new Date(today.getTime() - days * 86_400_000);
    switch (period) {
        case 'today':
            return { start: today, end: now, label: 'Today' };
        case 'yesterday':
            return { start: daysAgo(1), end: new Date(today.getTime() - 1), label: 'Yesterday' };
        case 'this-week':
            return { start: daysAgo((today.getDay() + 1) % 7), end: now, label: 'This week' };
        case 'this-month':
            return {
                start: new Date(today.getFullYear(), today.getMonth(), 1),
                end: now,
                label: 'This month',
            };
        case 'last-month': {
            const start = new Date(today.getFullYear(), today.getMonth() - 1, 1);
            return {
                start,
                end: new Date(today.getFullYear(), today.getMonth(), 1, 0, 0, 0, -1),
                label: 'Last month',
            };
        }
        case 'last-24-hours':
            return { start: new Date(now.getTime() - 86_400_000), end: now, label: 'Last 24 hours' };
        case 'last-7-days':
            return { start: daysAgo(6), end: now, label: 'Last 7 days' };
        case 'last-30-days':
            return { start: daysAgo(29), end: now, label: 'Last 30 days' };
        case 'last-90-days':
            return { start: daysAgo(89), end: now, label: 'Last 90 days' };
        case 'last-365-days':
            return { start: daysAgo(364), end: now, label: 'Last 365 days' };
        case 'custom':
            return {
                start: startDate ? new Date(`${startDate.slice(0, 10)}T00:00:00`) : daysAgo(29),
                end: endDate ? new Date(`${endDate.slice(0, 10)}T23:59:59.999`) : now,
                label: 'Custom range',
            };
        default:
            return { start: new Date(0), end: now, label: 'All time' };
    }
}

export const withinPeriod = (value: string, period: Period) => {
    const time = Date.parse(value);
    return time >= period.start.getTime() && time <= period.end.getTime();
};
