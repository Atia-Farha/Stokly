import { clone, delay, fail, inDateRange, matchesText, newId, nowIso, paginate } from './data/query';
import { tables, update, type DataTables } from './data/store';
const encodePathSegment = (value: string): string => encodeURIComponent(value);

export interface CreateCustomerData {
    name: string;
    email: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
    notes?: string;
}

export interface UpdateCustomerData {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
    status?: 'active' | 'inactive' | 'blocked';
    notes?: string;
}

export interface Customer {
    id: string;
    name: string;
    email: string;
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
    status: 'active' | 'inactive' | 'blocked';
    totalSpent: number;
    totalOrders: number;
    lastOrderDate?: string;
    notes?: string;
    createdAt: string;
    updatedAt: string;
}

export interface CustomerQuery {
    search?: string;
    status?: 'active' | 'inactive' | 'blocked';
    city?: string;
    state?: string;
    country?: string;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
}

export interface CustomersResponse {
    customers: Customer[];
    total: number;
    page: number;
    totalPages: number;
}

export interface CustomerStats {
    total: number;
    active: number;
    inactive: number;
    blocked: number;
    totalSpent: number;
    averageSpent: number;
}

/** Find a customer by phone or email, or create one. Used by POS and storefront checkout. */
export function upsertCustomer(data: DataTables, details: { name?: string; email?: string; phone?: string; address?: string; city?: string }): Customer | undefined {
    const phone = details.phone?.replace(/\s/g, '');
    if (!details.name && !phone && !details.email) return undefined;
    const existing = data.customers.find((customer) => (phone && customer.phone?.replace(/[\s-]/g, '') === phone.replace(/-/g, '')) || (details.email && customer.email?.toLowerCase() === details.email.toLowerCase()));
    if (existing) return existing;
    const now = nowIso();
    const customer: Customer = {
        id: newId('cus'),
        name: details.name || 'Customer',
        email: details.email || '',
        phone: details.phone,
        address: details.address,
        city: details.city || 'Dhaka',
        country: 'Bangladesh',
        status: 'active',
        totalSpent: 0,
        totalOrders: 0,
        createdAt: now,
        updatedAt: now,
    };
    data.customers.push(customer);
    return customer;
}

/** Recalculate a customer's totals from their orders. */
export function refreshCustomerTotals(data: DataTables, customerId?: string) {
    if (!customerId) return;
    const customer = data.customers.find((item) => item.id === customerId);
    if (!customer) return;
    const orders = data.orders.filter((order) => order.customerId === customerId && order.status !== 'cancelled').sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    customer.totalOrders = orders.length;
    customer.totalSpent = orders.reduce((total, order) => total + Number(order.total), 0);
    customer.lastOrderDate = orders.at(-1)?.createdAt;
    customer.updatedAt = nowIso();
}

function findCustomer(data: DataTables, id: string) {
    const customer = data.customers.find((item) => item.id === id);
    if (!customer) fail(404, 'Customer not found');
    return customer;
}

class CustomersService {
    async createCustomer(data: CreateCustomerData): Promise<Customer> {
        await delay();
        return update((db) => {
            if (data.email && db.customers.some((customer) => customer.email?.toLowerCase() === data.email.toLowerCase())) fail(409, 'A customer with this email already exists');
            const now = nowIso();
            const customer: Customer = {
                id: newId('cus'),
                ...data,
                status: 'active',
                totalSpent: 0,
                totalOrders: 0,
                createdAt: now,
                updatedAt: now,
            };
            db.customers.push(customer);
            return clone(customer);
        });
    }

    async getCustomers(query: CustomerQuery = {}): Promise<CustomersResponse> {
        await delay();
        const rows = tables()
            .customers.filter((customer) => matchesText(query.search, customer.name, customer.email, customer.phone, customer.city) && (!query.status || customer.status === query.status) && (!query.city || customer.city === query.city) && (!query.state || customer.state === query.state) && (!query.country || customer.country === query.country) && (!query.startDate && !query.endDate ? true : inDateRange(customer.createdAt, query.startDate, query.endDate)))
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        const page = paginate(rows, query.page, query.limit, 100);
        return {
            customers: clone(page.rows),
            total: page.total,
            page: page.page,
            totalPages: page.totalPages,
        };
    }

    async getCustomer(id: string): Promise<Customer> {
        await delay();
        return clone(findCustomer(tables(), id));
    }

    async updateCustomer(id: string, data: UpdateCustomerData): Promise<Customer> {
        await delay();
        return update((db) => {
            const customer = findCustomer(db, id);
            Object.assign(customer, data, { updatedAt: nowIso() });
            return clone(customer);
        });
    }

    async deleteCustomer(id: string): Promise<void> {
        await delay();
        update((db) => {
            findCustomer(db, id);
            db.customers = db.customers.filter((customer) => customer.id !== id);
        });
    }

    async getCustomerStats(): Promise<CustomerStats> {
        await delay();
        const customers = tables().customers;
        const totalSpent = customers.reduce((total, customer) => total + Number(customer.totalSpent), 0);
        return {
            total: customers.length,
            active: customers.filter((customer) => customer.status === 'active').length,
            inactive: customers.filter((customer) => customer.status === 'inactive').length,
            blocked: customers.filter((customer) => customer.status === 'blocked').length,
            totalSpent,
            averageSpent: customers.length ? Math.round(totalSpent / customers.length) : 0,
        };
    }

    async getCustomerOrders(id: string): Promise<any[]> {
        await delay();
        return clone(
            tables()
                .orders.filter((order) => order.customerId === id)
                .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
        );
    }

    async updateCustomerStats(customerId: string, _orderValue: number): Promise<void> {
        await delay(40);
        update((db) => refreshCustomerTotals(db, customerId));
    }

    async getTopCustomers(limit = 5): Promise<Customer[]> {
        await delay();
        return clone([...tables().customers].sort((left, right) => right.totalSpent - left.totalSpent).slice(0, limit));
    }
}

export const customersService = new CustomersService();
