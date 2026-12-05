import { delay, resolvePeriod, withinPeriod } from './data/query';
import { tables } from './data/store';
import { withDerivedFields } from './inventory-service';
import { computeOrderStats } from './orders-service';
import { computeProfitByProduct, salesInPeriod, topProducts } from './pos-service';
export interface DashboardStats {
    overview: {
        yesterdayProfit: any;
        totalProducts: number;
        totalCustomers: number;
        currentMonthOrders: number;
        totalRevenue: number;
        totalExpenses: number;
        netProfit: number;
        monthlyGrowth: number;
        weekProfit: number;
        monthProfit: number;
        weekExpenses: number;
        monthlyExpenses: number;
    };
    inventory: {
        totalProducts: number;
        lowStockProducts: number;
        outOfStockProducts: number;
        totalValue: number;
    };
    sales: {
        totalSales: number;
        totalOrders: number;
        averageOrderValue: number;
        topProducts: any[];
    };
    customers: {
        total: number;
        active: number;
        inactive: number;
        totalSpent: number;
        averageSpent: number;
    };
    orders: {
        total: number;
        pending: number;
        confirmed: number;
        shipped: number;
        delivered: number;
        cancelled: number;
        totalRevenue: number;
    };
    invoices: {
        total: number;
        paid: number;
        pending: number;
        overdue: number;
        totalAmount: number;
    };
    delivery: {
        total: number;
        pending: number;
        inTransit: number;
        delivered: number;
        failed: number;
    };
    expenses: {
        total: number;
        totalAmount: number;
        averageAmount: number;
    };
    suppliers: {
        total: number;
        active: number;
        inactive: number;
    };
}

export interface RecentActivity {
    type: string;
    id: string;
    description: string;
    amount: number;
    status?: string;
    createdAt: string;
}

const sumOf = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((total, row) => total + (Number(pick(row)) || 0), 0);

class DashboardService {
    /** Figures for the rolling last 30 days unless stated otherwise. */
    async getStats(): Promise<DashboardStats> {
        await delay();
        const data = tables();
        const month = resolvePeriod('last-30-days');
        const previousMonth = {
            start: new Date(month.start.getTime() - 30 * 86_400_000),
            end: new Date(month.start.getTime() - 1),
            label: '',
        };
        const week = resolvePeriod('last-7-days');
        const yesterday = resolvePeriod('yesterday');
        const monthSales = salesInPeriod(data.orders, month);
        const previousSales = salesInPeriod(data.orders, previousMonth);
        const products = data.products.map(withDerivedFields);
        const profit = (period: ReturnType<typeof resolvePeriod>) => sumOf(computeProfitByProduct(salesInPeriod(data.orders, period)), (row) => row.totalProfit);
        const monthExpenses = data.expenses.filter((expense) => withinPeriod(expense.expenseDate, month));
        const weekExpenses = data.expenses.filter((expense) => withinPeriod(expense.expenseDate, week));
        const totalRevenue = sumOf(monthSales, (order) => order.total);
        const previousRevenue = sumOf(previousSales, (order) => order.total);
        const totalExpenses = sumOf(monthExpenses, (expense) => expense.amount);
        const orderStats = computeOrderStats(data.orders);
        const activeCustomers = data.customers.filter((customer) => customer.status === 'active');
        const customerSpend = sumOf(data.customers, (customer) => customer.totalSpent);
        const deliveries = data.deliveries;

        return {
            overview: {
                yesterdayProfit: profit(yesterday),
                totalProducts: products.length,
                totalCustomers: data.customers.length,
                currentMonthOrders: monthSales.length,
                totalRevenue,
                totalExpenses,
                netProfit: profit(month) - totalExpenses,
                monthlyGrowth: previousRevenue ? Math.round(((totalRevenue - previousRevenue) / previousRevenue) * 1000) / 10 : 0,
                weekProfit: profit(week),
                monthProfit: profit(month),
                weekExpenses: sumOf(weekExpenses, (expense) => expense.amount),
                monthlyExpenses: totalExpenses,
            },
            inventory: {
                totalProducts: products.filter((product) => product.stock > 0).length,
                lowStockProducts: products.filter((product) => product.stockStatus === 'low_stock').length,
                outOfStockProducts: products.filter((product) => product.stockStatus === 'out_of_stock').length,
                totalValue: sumOf(products, (product) => product.totalValue),
            },
            sales: {
                totalSales: totalRevenue,
                totalOrders: monthSales.length,
                averageOrderValue: monthSales.length ? Math.round(totalRevenue / monthSales.length) : 0,
                topProducts: topProducts(monthSales),
            },
            customers: {
                total: data.customers.length,
                active: activeCustomers.length,
                inactive: data.customers.length - activeCustomers.length,
                totalSpent: customerSpend,
                averageSpent: data.customers.length ? Math.round(customerSpend / data.customers.length) : 0,
            },
            orders: {
                total: orderStats.total,
                pending: orderStats.pending,
                confirmed: orderStats.confirmed,
                shipped: orderStats.shipped,
                delivered: orderStats.delivered,
                cancelled: orderStats.cancelled,
                totalRevenue: orderStats.totalRevenue,
            },
            invoices: {
                total: data.invoices.length,
                paid: data.invoices.filter((invoice) => invoice.status === 'paid').length,
                pending: data.invoices.filter((invoice) => invoice.status === 'sent' || invoice.status === 'draft').length,
                overdue: data.invoices.filter((invoice) => invoice.status === 'overdue').length,
                totalAmount: sumOf(data.invoices, (invoice) => invoice.total),
            },
            delivery: {
                total: deliveries.length,
                pending: deliveries.filter((delivery) => delivery.status === 'pending' || delivery.status === 'assigned').length,
                inTransit: deliveries.filter((delivery) => delivery.status === 'in_transit' || delivery.status === 'picked_up').length,
                delivered: deliveries.filter((delivery) => delivery.status === 'delivered').length,
                failed: deliveries.filter((delivery) => delivery.status === 'failed' || delivery.status === 'returned').length,
            },
            expenses: {
                total: monthExpenses.length,
                totalAmount: totalExpenses,
                averageAmount: monthExpenses.length ? Math.round(totalExpenses / monthExpenses.length) : 0,
            },
            suppliers: {
                total: data.suppliers.length,
                active: data.suppliers.filter((supplier) => supplier.status === 'active').length,
                inactive: data.suppliers.filter((supplier) => supplier.status === 'inactive').length,
            },
        };
    }

    async getRecentActivity(limit = 10): Promise<RecentActivity[]> {
        await delay();
        const channel: Record<string, string> = {
            pos: 'Counter sale',
            storefront: 'Online order',
            manual: 'Manual order',
        };
        return [...tables().orders]
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
            .slice(0, limit)
            .map((order) => ({
                type: 'order',
                id: order.id,
                description: `${channel[order.source] || 'Order'} ${order.orderNumber} · ${order.customerName || 'Walk-in customer'}`,
                amount: order.total,
                status: order.status,
                createdAt: order.createdAt,
            }));
    }
}

export const dashboardService = new DashboardService();
