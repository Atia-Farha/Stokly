/**
 * Local data source for Stokly's frontend-only build.
 *
 * Seed data lives as plain JSON in /DemoData (shaped like API responses).
 * This module loads it, moves every date so the newest records land on
 * "today", keeps it in memory and saves changes to localStorage so that
 * new products, sales, orders and website edits survive a reload.
 *
 * Services in lib/*-service.ts are the only callers. Swapping them to a real
 * backend later means replacing their bodies; this module can then be removed.
 */
import meta from '@/DemoData/meta.json';
import userJson from '@/DemoData/account/user.json';
import teamJson from '@/DemoData/account/team.json';
import permissionsJson from '@/DemoData/account/permissions.json';
import invitationsJson from '@/DemoData/account/invitations.json';
import organizationJson from '@/DemoData/settings/organization.json';
import currenciesJson from '@/DemoData/settings/currencies.json';
import subscriptionJson from '@/DemoData/subscription/current.json';
import plansJson from '@/DemoData/subscription/plans.json';
import paymentsJson from '@/DemoData/subscription/payments.json';
import productsJson from '@/DemoData/inventory/products.json';
import categoriesJson from '@/DemoData/inventory/categories.json';
import movementsJson from '@/DemoData/inventory/stock-movements.json';
import customersJson from '@/DemoData/customers.json';
import suppliersJson from '@/DemoData/suppliers.json';
import expensesJson from '@/DemoData/expenses.json';
import ordersJson from '@/DemoData/sales/orders.json';
import deliveriesJson from '@/DemoData/sales/deliveries.json';
import invoicesJson from '@/DemoData/sales/invoices.json';
import hrmSettingsJson from '@/DemoData/hrm/settings.json';
import departmentsJson from '@/DemoData/hrm/departments.json';
import designationsJson from '@/DemoData/hrm/designations.json';
import employeesJson from '@/DemoData/hrm/employees.json';
import compensationsJson from '@/DemoData/hrm/compensations.json';
import holidaysJson from '@/DemoData/hrm/holidays.json';
import attendanceJson from '@/DemoData/hrm/attendance.json';
import payrollJson from '@/DemoData/hrm/payroll-runs.json';
import smsBalanceJson from '@/DemoData/sms/balance.json';
import smsPackagesJson from '@/DemoData/sms/packages.json';
import smsLogsJson from '@/DemoData/sms/logs.json';
import smsSettingsJson from '@/DemoData/sms/settings.json';
import siteJson from '@/DemoData/storefront/site.json';
import pagesJson from '@/DemoData/storefront/pages.json';
import revisionsJson from '@/DemoData/storefront/revisions.json';
import assetsJson from '@/DemoData/storefront/assets.json';

import type { Category, Product, StockMovement } from '../inventory-service';
import type { Customer } from '../customers-service';
import type { Supplier } from '../supplier-service';
import type { Expense } from '../expenses-service';
import type { Order } from '../orders-service';
import type { Delivery } from '../delivery-service';
import type { Invoice } from '../invoices-service';
import type { AttendanceRecord, Compensation, Employee, Holiday, HrmSettings, OrganizationUnit, PayrollRun } from '../hrm-service';
import type { OrganizationSettings } from '../settings-service';
import type { Currency, UserCurrency } from '../currency-service';
import type { Invitation, PublicSmsSettings, SmsBalance, SmsLog, SmsPackage, Subscription, SubscriptionPlan, User, UserPermission } from '../types';
import type { StorefrontAsset, StorefrontDocument, StorefrontPage, StorefrontPageRevision, StorefrontSite } from '../storefront-types';

export type StoredUser = Omit<User, 'organization'>;
export type StoredInvitation = Omit<Invitation, 'organization' | 'invitedBy'> & {
    invitedById: string;
};
export type StoredMovement = StockMovement & { productId: string };
export type StoredDelivery = Delivery & {
    timeline: Array<{ status: string; note: string; at: string }>;
};
export type StoredInvoice = Invoice & { orderId?: string };
export type StoredEmployee = Omit<Employee, 'department' | 'designation'>;
export type StoredAttendance = Omit<AttendanceRecord, 'employee'>;
export type StoredRevision = StorefrontPageRevision & { document: StorefrontDocument };
export interface Plan {
    id: string;
    name: string;
    planType: SubscriptionPlan;
    description: string;
    price: number;
    currency: string;
    durationDays: number;
    features: string[];
    maxUsers: number | null;
    maxInventoryItems: number | null;
    isActive: boolean;
    isPopular: boolean;
}
export interface PaymentRecord {
    id: string;
    paymentId: string;
    invoiceNumber: string;
    amount: number;
    currency: string;
    status: string;
    paymentMethod: string;
    transactionId: string;
    cardType?: string;
    paymentDate: string;
    createdAt: string;
    planType: SubscriptionPlan;
}

export interface DataTables {
    version: number;
    /** Days after meta.anchorDate that the dates in this copy are aligned to. */
    day: number;
    user: StoredUser;
    team: StoredUser[];
    permissions: UserPermission[];
    invitations: StoredInvitation[];
    organization: OrganizationSettings;
    subscription: Subscription;
    plans: Plan[];
    payments: PaymentRecord[];
    currency: { all: Currency[]; popular: string[]; user: UserCurrency };
    products: Product[];
    categories: Category[];
    stockMovements: StoredMovement[];
    customers: Customer[];
    suppliers: Supplier[];
    expenses: Expense[];
    orders: Order[];
    deliveries: StoredDelivery[];
    invoices: StoredInvoice[];
    hrm: {
        settings: HrmSettings;
        departments: OrganizationUnit[];
        designations: OrganizationUnit[];
        employees: StoredEmployee[];
        compensations: Compensation[];
        holidays: Holiday[];
        attendance: StoredAttendance[];
        payrollRuns: PayrollRun[];
    };
    sms: { balance: SmsBalance; packages: SmsPackage[]; logs: SmsLog[]; settings: PublicSmsSettings };
    storefront: {
        site: StorefrontSite;
        pages: StorefrontPage[];
        revisions: Record<string, StoredRevision[]>;
        assets: StorefrontAsset[];
    };
}

const DATA_VERSION = 1;
const STORAGE_KEY = 'stokly-demo-data:v1';
const DAY = 86_400_000;
const ANCHOR = Date.parse(`${meta.anchorDate}T00:00:00Z`);

const json = <T>(value: unknown) => value as T;

function seedTables(): DataTables {
    return JSON.parse(
        JSON.stringify({
            version: DATA_VERSION,
            day: 0,
            user: json<StoredUser>(userJson),
            team: json<StoredUser[]>(teamJson),
            permissions: json<UserPermission[]>(permissionsJson),
            invitations: json<StoredInvitation[]>(invitationsJson),
            organization: json<OrganizationSettings>(organizationJson),
            subscription: json<Subscription>(subscriptionJson),
            plans: json<Plan[]>(plansJson),
            payments: json<PaymentRecord[]>(paymentsJson),
            currency: json<DataTables['currency']>(currenciesJson),
            products: json<Product[]>(productsJson),
            categories: json<Category[]>(categoriesJson),
            stockMovements: json<StoredMovement[]>(movementsJson),
            customers: json<Customer[]>(customersJson),
            suppliers: json<Supplier[]>(suppliersJson),
            expenses: json<Expense[]>(expensesJson),
            orders: json<Order[]>(ordersJson),
            deliveries: json<StoredDelivery[]>(deliveriesJson),
            invoices: json<StoredInvoice[]>(invoicesJson),
            hrm: {
                settings: json<HrmSettings>(hrmSettingsJson),
                departments: json<OrganizationUnit[]>(departmentsJson),
                designations: json<OrganizationUnit[]>(designationsJson),
                employees: json<StoredEmployee[]>(employeesJson),
                compensations: json<Compensation[]>(compensationsJson),
                holidays: json<Holiday[]>(holidaysJson),
                attendance: json<StoredAttendance[]>(attendanceJson),
                payrollRuns: json<PayrollRun[]>(payrollJson),
            },
            sms: {
                balance: json<SmsBalance>(smsBalanceJson),
                packages: json<SmsPackage[]>(smsPackagesJson),
                logs: json<SmsLog[]>(smsLogsJson),
                settings: json<PublicSmsSettings>(smsSettingsJson),
            },
            storefront: {
                site: json<StorefrontSite>(siteJson),
                pages: json<StorefrontPage[]>(pagesJson),
                revisions: json<Record<string, StoredRevision[]>>(revisionsJson),
                assets: json<StorefrontAsset[]>(assetsJson),
            },
        } satisfies DataTables)
    );
}

/**
 * The seed's most recent activity (morning sales, staff check-ins) ends around 10:30.
 * Until this local hour the data stays aligned to the previous day, so no record
 * ever appears to be in the future.
 */
const DAY_STARTS_AT_HOUR = 11;

/** Whole days between the anchor date and the viewer's current business day. */
function currentDay() {
    const now = new Date(Date.now() - DAY_STARTS_AT_HOUR * 3_600_000);
    return Math.round((Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - ANCHOR) / DAY);
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATETIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function shiftDates<T>(value: T, days: number): T {
    if (!days) return value;
    const visit = (item: unknown): unknown => {
        if (typeof item === 'string') {
            if (ISO_DATETIME.test(item)) return new Date(Date.parse(item) + days * DAY).toISOString();
            if (ISO_DATE.test(item)) return new Date(Date.parse(`${item}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
            return item;
        }
        if (Array.isArray(item)) return item.map(visit);
        if (item && typeof item === 'object') return Object.fromEntries(Object.entries(item).map(([key, entry]) => [key, visit(entry)]));
        return item;
    };
    return visit(value) as T;
}

const monthIndex = (day: number) => {
    const date = new Date(ANCHOR + day * DAY);
    return date.getUTCFullYear() * 12 + date.getUTCMonth();
};

/** Payroll runs belong to calendar months, so they move by whole months rather than days. */
function alignPayroll(runs: PayrollRun[], fromDay: number, toDay: number) {
    const months = monthIndex(toDay) - monthIndex(fromDay);
    if (!months) return runs;
    return runs.map((run) => {
        const index = run.year * 12 + (run.month - 1) + months;
        const year = Math.floor(index / 12);
        const month = (index % 12) + 1;
        const periodStart = new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 10);
        const periodEnd = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
        return { ...run, year, month, periodStart, periodEnd };
    });
}

function alignToToday(tables: DataTables, today: number): DataTables {
    const delta = today - tables.day;
    if (!delta) return tables;
    const originalRuns = tables.hrm.payrollRuns;
    const shifted = shiftDates(tables, delta);
    shifted.hrm.payrollRuns = alignPayroll(originalRuns, tables.day, today).map((run, index) => ({
        ...run,
        paidAt: shifted.hrm.payrollRuns[index]?.paidAt,
    }));
    shifted.day = today;
    return shifted;
}

const isBrowser = () => typeof window !== 'undefined' && typeof localStorage !== 'undefined';

let cache: DataTables | null = null;
let serverCache: DataTables | null = null;

function readSaved(): DataTables | null {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const saved = JSON.parse(raw) as DataTables;
        return saved.version === DATA_VERSION ? saved : null;
    } catch {
        return null;
    }
}

function writeNow() {
    if (!cache || !isBrowser()) return;
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
    } catch (error) {
        console.warn('Stokly demo data could not be saved in this browser', error);
    }
}

if (isBrowser()) {
    // Another tab (for example the public storefront) changed the data: reload it on next read.
    window.addEventListener('storage', (event) => {
        if (event.key === STORAGE_KEY) cache = null;
    });
}

/** The current tables. On the server this is always the pristine seed. */
export function tables(): DataTables {
    const today = currentDay();
    if (!isBrowser()) {
        if (!serverCache || serverCache.day !== today) serverCache = alignToToday(seedTables(), today);
        return serverCache;
    }
    if (cache && cache.day === today) return cache;
    const saved = cache ?? readSaved();
    cache = alignToToday(saved ?? seedTables(), today);
    if (saved && saved.day !== today) writeNow();
    return cache;
}

/** Apply a change to the tables and persist it. */
export function update<T>(change: (data: DataTables) => T): T {
    const data = tables();
    const result = change(data);
    writeNow();
    return result;
}

/** Throw away every change made in this browser and start again from the JSON seed. */
export function resetDemoData() {
    cache = null;
    if (!isBrowser()) return;
    localStorage.removeItem(STORAGE_KEY);
    for (const key of Object.keys(localStorage)) {
        if (key.startsWith('stokly-cart:') || key.startsWith('stokly-cms-draft:') || key.startsWith('stokly-recent-orders:')) localStorage.removeItem(key);
    }
}

export const demoLogin = meta.login;
