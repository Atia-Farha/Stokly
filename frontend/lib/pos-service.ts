import { clone, delay, resolvePeriod, withinPeriod, type Period } from './data/query';
import { tables, update } from './data/store';
import { insertOrder } from './orders-service';
import type { Order } from './orders-service';
export interface PosItem {
    productId: string;
    productName: string;
    productSku?: string;
    unitPrice: number;
    unitCost?: number;
    quantity: number;
    discountAmount?: number;
    total: number;
}

export interface CreateSaleData {
    customerId?: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    items: PosItem[];
    subtotal: number;
    taxAmount?: number;
    discountAmount?: number;
    shippingAmount?: number;
    total: number;
    paidAmount: number; // Added paidAmount field
    paymentMethod: 'cash' | 'card' | 'bank_transfer' | 'mobile_money' | 'credit' | 'cod';
    notes?: string;
    paperflyOrderNumber?: string;
}

export interface Sale {
    id: string;
    orderNumber: string;
    customerName?: string;
    customerEmail?: string;
    customerPhone?: string;
    items: any[];
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    total: number;
    paidAmount: number; // Added paidAmount field
    paymentMethod: string;
    notes?: string;
    createdAt: string;
}

export interface PosStats {
    totalSales: number;
    totalOrders: number;
    averageOrderValue: number;
    topProducts: {
        name: string;
        sold: number;
        revenue: number;
    }[];
    salesByPeriod?: {
        period: string;
        sales: number;
        orders: number;
        change: string;
    }[];
}

export interface SalesPeriod {
    period?: 'today' | 'yesterday' | 'this-week' | 'this-month' | 'last-month' | 'last-24-hours' | 'last-7-days' | 'last-30-days' | 'last-90-days' | 'last-365-days' | 'custom';
    startDate?: string;
    endDate?: string;
}

export interface ProductProfit {
    productId: string;
    productName: string;
    totalRevenue: number;
    totalCost: number;
    totalDiscount: number;
    totalProfit: number;
    quantitySold: number;
    averageSellingPrice: number;
    averageCost: number;
    profitMargin: number;
}

export interface ProfitStats {
    period: string;
    totalProfit: number;
    paidProfit: number;
    totalRevenue: number;
    totalCost: number;
    totalDiscount: number;
    profitMargin: number;
    paidProfitMargin: number;
    topProfitableProducts: ProductProfit[];
    summary: {
        averageProfitPerSale: number;
        averagePaidProfitPerSale: number;
        highestProfitProduct: ProductProfit | null;
        lowestProfitProduct: ProductProfit | null;
    };
}

const countsAsSale = (order: Order) => order.status !== 'cancelled' && order.status !== 'returned';

export function salesInPeriod(orders: Order[], period: Period) {
    return orders.filter((order) => countsAsSale(order) && withinPeriod(order.createdAt, period));
}

const shortDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
const shortMonth = new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit' });

/** Revenue and order count per day (≤ 45 days), week (≤ 180 days) or month. */
export function salesSeries(orders: Order[], period: Period) {
    const span = (period.end.getTime() - Math.max(period.start.getTime(), Date.parse(orders[0]?.createdAt || period.end.toISOString()))) / 86_400_000;
    const bucket = span <= 45 ? 'day' : span <= 180 ? 'week' : 'month';
    const keyOf = (date: Date) => {
        if (bucket === 'month') return new Date(date.getFullYear(), date.getMonth(), 1);
        const day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        if (bucket === 'week') day.setDate(day.getDate() - day.getDay());
        return day;
    };
    const buckets = new Map<number, { label: string; sales: number; orders: number }>();
    const first = keyOf(new Date(Math.max(period.start.getTime(), Date.parse(orders[0]?.createdAt || period.end.toISOString()))));
    for (const cursor = new Date(first); cursor <= period.end;) {
        buckets.set(cursor.getTime(), {
            label: bucket === 'month' ? shortMonth.format(cursor) : shortDate.format(cursor),
            sales: 0,
            orders: 0,
        });
        if (bucket === 'month') cursor.setMonth(cursor.getMonth() + 1);
        else cursor.setDate(cursor.getDate() + (bucket === 'week' ? 7 : 1));
    }
    for (const order of orders) {
        const entry = buckets.get(keyOf(new Date(order.createdAt)).getTime());
        if (!entry) continue;
        entry.sales += Number(order.total);
        entry.orders += 1;
    }
    const rows = [...buckets.values()];
    return rows.map((row, index) => {
        const previous = rows[index - 1]?.sales;
        const change = previous ? ((row.sales - previous) / previous) * 100 : 0;
        return {
            period: row.label,
            sales: Math.round(row.sales),
            orders: row.orders,
            change: `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`,
        };
    });
}

export function topProducts(orders: Order[], limit = 5) {
    const totals = new Map<string, { name: string; sold: number; revenue: number }>();
    for (const order of orders) {
        for (const item of order.items) {
            const entry = totals.get(item.productId) || { name: item.productName, sold: 0, revenue: 0 };
            entry.sold += Number(item.quantity);
            entry.revenue += Number(item.total);
            totals.set(item.productId, entry);
        }
    }
    return [...totals.values()].sort((left, right) => right.revenue - left.revenue).slice(0, limit);
}

export function computeProfitByProduct(orders: Order[]): ProductProfit[] {
    const products = tables().products;
    const totals = new Map<string, ProductProfit & { revenueWeight: number }>();
    for (const order of orders) {
        const orderDiscountShare = order.subtotal ? Number(order.discountAmount) / Number(order.subtotal) : 0;
        for (const item of order.items) {
            const cost = Number(item.unitCost ?? products.find((product) => product.id === item.productId)?.cost ?? 0);
            const entry =
                totals.get(item.productId) ||
                ({
                    productId: item.productId,
                    productName: item.productName,
                    totalRevenue: 0,
                    totalCost: 0,
                    totalDiscount: 0,
                    totalProfit: 0,
                    quantitySold: 0,
                    averageSellingPrice: 0,
                    averageCost: 0,
                    profitMargin: 0,
                    revenueWeight: 0,
                } as ProductProfit & { revenueWeight: number });
            const discount = Number(item.discountAmount || 0) + Number(item.total) * orderDiscountShare;
            entry.totalRevenue += Number(item.total);
            entry.totalCost += cost * Number(item.quantity);
            entry.totalDiscount += discount;
            entry.quantitySold += Number(item.quantity);
            totals.set(item.productId, entry);
        }
    }
    return [...totals.values()]
        .map(({ revenueWeight: _unused, ...entry }) => {
            const totalProfit = entry.totalRevenue - entry.totalDiscount - entry.totalCost;
            return {
                ...entry,
                totalRevenue: Math.round(entry.totalRevenue),
                totalCost: Math.round(entry.totalCost),
                totalDiscount: Math.round(entry.totalDiscount),
                totalProfit: Math.round(totalProfit),
                averageSellingPrice: entry.quantitySold ? Math.round(entry.totalRevenue / entry.quantitySold) : 0,
                averageCost: entry.quantitySold ? Math.round(entry.totalCost / entry.quantitySold) : 0,
                profitMargin: entry.totalRevenue ? Math.round((totalProfit / entry.totalRevenue) * 1000) / 10 : 0,
            };
        })
        .sort((left, right) => right.totalProfit - left.totalProfit);
}

const toSale = (order: Order): Sale => ({
    id: order.id,
    orderNumber: order.orderNumber,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    customerPhone: order.customerPhone,
    items: order.items,
    subtotal: order.subtotal,
    taxAmount: order.taxAmount,
    discountAmount: order.discountAmount,
    total: order.total,
    paidAmount: order.paidAmount,
    paymentMethod: order.paymentMethod || 'cash',
    notes: order.notes,
    createdAt: order.createdAt,
});

const periodOf = (params?: SalesPeriod & { period?: string }) => resolvePeriod(params?.period, params?.startDate, params?.endDate);

class PosService {
    async createSale(data: CreateSaleData): Promise<Sale> {
        await delay();
        if (!data.items?.length)
            throw Object.assign(new Error('Add at least one item'), {
                response: { status: 400, data: { message: 'Add at least one item' } },
            });
        return update((db) => {
            const fullyPaid = Number(data.paidAmount) >= Number(data.total);
            const order = insertOrder(db, {
                ...data,
                source: 'pos',
                status: data.paymentMethod === 'cod' ? 'confirmed' : 'delivered',
                paymentStatus: fullyPaid ? 'paid' : Number(data.paidAmount) > 0 ? 'partial' : data.paymentMethod === 'cod' ? 'cod' : 'pending',
                paymentMethod: data.paymentMethod,
                paidAmount: data.paidAmount,
            });
            return clone(toSale(order));
        });
    }

    async getRecentSales(limit = 10): Promise<Sale[]> {
        await delay();
        return clone(
            tables()
                .orders.filter((order) => order.source === 'pos')
                .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
                .slice(0, limit)
                .map(toSale)
        );
    }

    async getSalesStats(params?: SalesPeriod): Promise<PosStats> {
        await delay();
        const period = periodOf(params);
        const orders = salesInPeriod(tables().orders, period).sort((left, right) => left.createdAt.localeCompare(right.createdAt));
        const totalSales = orders.reduce((total, order) => total + Number(order.total), 0);
        return {
            totalSales,
            totalOrders: orders.length,
            averageOrderValue: orders.length ? Math.round(totalSales / orders.length) : 0,
            topProducts: topProducts(orders),
            salesByPeriod: salesSeries(orders, period),
        };
    }

    async getTopProducts(params?: SalesPeriod): Promise<any[]> {
        await delay();
        return topProducts(salesInPeriod(tables().orders, periodOf(params)), 10);
    }

    // Profit-related methods using the formula: profit = (Selling Price - Discount - Cost Price) × Quantity
    async getTotalProfit(params?: SalesPeriod): Promise<number> {
        await delay();
        return computeProfitByProduct(salesInPeriod(tables().orders, periodOf(params))).reduce((total, row) => total + row.totalProfit, 0);
    }

    async getProfitByProduct(params?: SalesPeriod): Promise<ProductProfit[]> {
        await delay();
        return computeProfitByProduct(salesInPeriod(tables().orders, periodOf(params)));
    }

    async getProfitStats(params?: SalesPeriod): Promise<ProfitStats> {
        await delay();
        const period = periodOf(params);
        const orders = salesInPeriod(tables().orders, period);
        const byProduct = computeProfitByProduct(orders);
        const paidOrders = orders.filter((order) => order.paymentStatus === 'paid');
        const paidByProduct = computeProfitByProduct(paidOrders);
        const totals = (rows: ProductProfit[]) => ({
            revenue: rows.reduce((total, row) => total + row.totalRevenue, 0),
            cost: rows.reduce((total, row) => total + row.totalCost, 0),
            discount: rows.reduce((total, row) => total + row.totalDiscount, 0),
            profit: rows.reduce((total, row) => total + row.totalProfit, 0),
        });
        const all = totals(byProduct);
        const paid = totals(paidByProduct);
        return {
            period: period.label,
            totalProfit: all.profit,
            paidProfit: paid.profit,
            totalRevenue: all.revenue,
            totalCost: all.cost,
            totalDiscount: all.discount,
            profitMargin: all.revenue ? Math.round((all.profit / all.revenue) * 1000) / 10 : 0,
            paidProfitMargin: paid.revenue ? Math.round((paid.profit / paid.revenue) * 1000) / 10 : 0,
            topProfitableProducts: byProduct.slice(0, 10),
            summary: {
                averageProfitPerSale: orders.length ? Math.round(all.profit / orders.length) : 0,
                averagePaidProfitPerSale: paidOrders.length ? Math.round(paid.profit / paidOrders.length) : 0,
                highestProfitProduct: byProduct[0] || null,
                lowestProfitProduct: byProduct.at(-1) || null,
            },
        };
    }

    /** Order lines whose cost is missing or zero (they would overstate profit). */
    async checkCostIssues(): Promise<{ issuesFound: number }> {
        await delay();
        const issuesFound = tables().orders.reduce((total, order) => total + order.items.filter((item) => !Number(item.unitCost)).length, 0);
        return { issuesFound };
    }

    /** Fill missing line costs from the current product cost. */
    async fixCostIssues(): Promise<{ fixed: number }> {
        await delay();
        return update((db) => {
            let fixed = 0;
            for (const order of db.orders) {
                for (const item of order.items) {
                    if (Number(item.unitCost)) continue;
                    const product = db.products.find((entry) => entry.id === item.productId);
                    if (product) {
                        item.unitCost = product.cost;
                        fixed += 1;
                    }
                }
            }
            return { fixed };
        });
    }
}

export const posService = new PosService();
