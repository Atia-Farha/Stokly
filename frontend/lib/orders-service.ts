import { clone, delay, fail, inDateRange, matchesText, newId, nowIso, paginate } from './data/query';
import { tables, update, type DataTables } from './data/store';
import { refreshCustomerTotals, upsertCustomer } from './customers-service';
import { deductStock } from './inventory-service';

export interface OrderItem {
    productId: string;
    productName: string;
    productSku?: string;
    unitPrice: number;
    quantity: number;
    discountAmount?: number;
    total: number;
}

export interface CreateOrderData {
    customerId?: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    items: OrderItem[];
    subtotal: number;
    taxAmount?: number;
    discountAmount?: number;
    shippingAmount?: number;
    total: number;
    shippingAddress?: string;
    shippingCity?: string;
    shippingState?: string;
    shippingZipCode?: string;
    shippingCountry?: string;
    notes?: string;
}

export interface UpdateOrderData {
    status?: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'returned';
    paymentStatus?: 'pending' | 'paid' | 'partial' | 'failed' | 'refunded' | 'cod';
    paymentMethod?: 'cash' | 'card' | 'bank_transfer' | 'mobile_money' | 'credit';
    paidAmount?: number;
    trackingNumber?: string;
    courierService?: string;
    paperflyOrderNumber?: string;
    notes?: string;
    shippingAddress?: string;
    shippingCity?: string;
    shippingState?: string;
    shippingZipCode?: string;
    shippingCountry?: string;
}

export interface Order {
    id: string;
    orderNumber: string;
    source: 'pos' | 'manual' | 'storefront';
    storefrontLocale?: string;
    customerId?: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    customer?: {
        id: string;
        name: string;
        email: string;
        phone?: string;
        address?: string;
        city?: string;
        state?: string;
        zipCode?: string;
        country?: string;
        status?: string;
        totalSpent?: string;
        totalOrders?: number;
        lastOrderDate?: string;
        notes?: string;
        organizationId?: string;
        createdAt?: string;
        updatedAt?: string;
    };
    items: any[];
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    shippingAmount: number;
    total: number;
    paidAmount: number;
    status: string;
    paymentStatus: string;
    paymentMethod?: string;
    shippingAddress?: string;
    shippingCity?: string;
    shippingState?: string;
    shippingZipCode?: string;
    shippingCountry?: string;
    trackingNumber?: string;
    courierService?: string;
    paperflyOrderNumber?: string;
    trackingStatus?: string;
    notes?: string;
    createdAt: string;
    updatedAt: string;
    ownerSeenAt?: string | null;
}

export interface OrderQuery {
    search?: string;
    status?: string;
    paymentStatus?: string;
    source?: string;
    customerId?: string;
    startDate?: string;
    endDate?: string;
    minAmount?: number;
    maxAmount?: number;
    page?: number;
    limit?: number;
}

export interface OrdersResponse {
    orders: Order[];
    total: number;
    page: number;
    totalPages: number;
}

export interface OrderStats {
    total: number;
    pending: number;
    confirmed: number;
    processing: number;
    shipped: number;
    delivered: number;
    cancelled: number;
    totalRevenue: number;
}

/** Next human-readable order number, e.g. SM-10342. */
export function nextOrderNumber(data: DataTables) {
    const highest = data.orders.reduce((max, order) => {
        const value = Number(order.orderNumber.replace(/\D/g, ''));
        return Number.isFinite(value) && value > max ? value : max;
    }, 10000);
    return `SM-${highest + 1}`;
}

/** Shared by POS sales, manual orders and storefront checkout. */
export function insertOrder(
    data: DataTables,
    input: CreateOrderData & {
        source: Order['source'];
        status?: string;
        paymentStatus?: string;
        paymentMethod?: string;
        paidAmount?: number;
        storefrontLocale?: string;
        ownerSeenAt?: string | null;
        paperflyOrderNumber?: string;
    }
): Order {
    const customer =
        (input.customerId && data.customers.find((item) => item.id === input.customerId)) ||
        upsertCustomer(data, {
            name: input.customerName,
            email: input.customerEmail,
            phone: input.customerPhone,
            address: input.shippingAddress,
            city: input.shippingCity,
        });
    const now = nowIso();
    const order: Order = {
        id: newId('ord'),
        orderNumber: nextOrderNumber(data),
        source: input.source,
        storefrontLocale: input.storefrontLocale,
        customerId: customer?.id,
        customerName: input.customerName || customer?.name || 'Walk-in customer',
        customerEmail: input.customerEmail || customer?.email,
        customerPhone: input.customerPhone || customer?.phone,
        customer: customer && {
            id: customer.id,
            name: customer.name,
            email: customer.email,
            phone: customer.phone,
            address: customer.address,
            city: customer.city,
        },
        items: input.items.map((item) => {
            const product = data.products.find((entry) => entry.id === item.productId);
            return {
                ...item,
                unitCost: (item as { unitCost?: number }).unitCost ?? product?.cost ?? 0,
                discountAmount: item.discountAmount ?? 0,
            };
        }),
        subtotal: Number(input.subtotal) || 0,
        taxAmount: Number(input.taxAmount) || 0,
        discountAmount: Number(input.discountAmount) || 0,
        shippingAmount: Number(input.shippingAmount) || 0,
        total: Number(input.total) || 0,
        paidAmount: Number(input.paidAmount) || 0,
        status: input.status || 'pending',
        paymentStatus: input.paymentStatus || 'pending',
        paymentMethod: input.paymentMethod,
        shippingAddress: input.shippingAddress,
        shippingCity: input.shippingCity,
        shippingState: input.shippingState,
        shippingZipCode: input.shippingZipCode,
        shippingCountry: input.shippingCountry,
        paperflyOrderNumber: input.paperflyOrderNumber,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
        ownerSeenAt: input.ownerSeenAt,
    };
    data.orders.push(order);
    deductStock(data, order.items, order.orderNumber);
    refreshCustomerTotals(data, order.customerId);
    return order;
}

export function computeOrderStats(orders: Order[]): OrderStats {
    const count = (status: string) => orders.filter((order) => order.status === status).length;
    return {
        total: orders.length,
        pending: count('pending'),
        confirmed: count('confirmed'),
        processing: count('processing'),
        shipped: count('shipped'),
        delivered: count('delivered'),
        cancelled: count('cancelled'),
        totalRevenue: orders.filter((order) => order.status !== 'cancelled' && order.status !== 'returned').reduce((total, order) => total + Number(order.total), 0),
    };
}

function findOrder(data: DataTables, id: string) {
    const order = data.orders.find((item) => item.id === id);
    if (!order) fail(404, 'Order not found');
    return order;
}

class OrdersService {
    async createOrder(data: CreateOrderData): Promise<Order> {
        await delay();
        return update((db) => clone(insertOrder(db, { ...data, source: 'manual' })));
    }

    async getOrders(query: OrderQuery = {}): Promise<OrdersResponse> {
        await delay();
        const rows = tables()
            .orders.filter((order) => matchesText(query.search, order.orderNumber, order.customerName, order.customerPhone, order.customerEmail, order.trackingNumber) && (!query.status || query.status === 'all' || order.status === query.status) && (!query.paymentStatus || query.paymentStatus === 'all' || order.paymentStatus === query.paymentStatus) && (!query.source || query.source === 'all' || order.source === query.source) && (!query.customerId || order.customerId === query.customerId) && (!query.startDate && !query.endDate ? true : inDateRange(order.createdAt, query.startDate, query.endDate)) && (query.minAmount === undefined || order.total >= Number(query.minAmount)) && (query.maxAmount === undefined || order.total <= Number(query.maxAmount)))
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        const page = paginate(rows, query.page, query.limit, 10);
        return {
            orders: clone(page.rows),
            total: page.total,
            page: page.page,
            totalPages: page.totalPages,
        };
    }

    async getOrder(id: string): Promise<Order> {
        await delay();
        return clone(findOrder(tables(), id));
    }

    async updateOrder(id: string, data: UpdateOrderData): Promise<Order> {
        await delay();
        return update((db) => {
            const order = findOrder(db, id);
            const changes = Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));
            Object.assign(order, changes, { updatedAt: nowIso() });
            if (changes.paymentStatus === 'paid' && changes.paidAmount === undefined) order.paidAmount = order.total;
            const delivery = db.deliveries.find((item) => item.orderId === order.id);
            if (delivery && changes.status) {
                const map: Record<string, typeof delivery.status> = {
                    confirmed: 'pending',
                    processing: 'assigned',
                    shipped: 'in_transit',
                    delivered: 'delivered',
                    returned: 'returned',
                };
                const next = map[String(changes.status)];
                if (next && next !== delivery.status) {
                    delivery.status = next;
                    delivery.courierStatus = next;
                    delivery.updatedAt = nowIso();
                    if (next === 'delivered') delivery.actualDeliveryDate = nowIso();
                    delivery.timeline.push({
                        status: next,
                        note: `Order marked ${changes.status}`,
                        at: nowIso(),
                    });
                }
            }
            refreshCustomerTotals(db, order.customerId);
            return clone(order);
        });
    }

    async deleteOrder(id: string, customerId: string, orderValue: number): Promise<void> {
        await delay();
        update((db) => {
            findOrder(db, id);
            db.orders = db.orders.filter((order) => order.id !== id);
            db.deliveries = db.deliveries.filter((delivery) => delivery.orderId !== id);
            refreshCustomerTotals(db, customerId);
        });
        void orderValue;
    }

    async getOrderStats(): Promise<OrderStats> {
        await delay();
        return computeOrderStats(tables().orders);
    }

    async getStorefrontUnseenCount(): Promise<number> {
        await delay(60);
        return tables().orders.filter((order) => order.source === 'storefront' && !order.ownerSeenAt).length;
    }

    async markStorefrontSeen(id: string): Promise<void> {
        await delay(60);
        update((db) => {
            const order = findOrder(db, id);
            order.ownerSeenAt = order.ownerSeenAt || nowIso();
        });
    }
}

export const ordersService = new OrdersService();
