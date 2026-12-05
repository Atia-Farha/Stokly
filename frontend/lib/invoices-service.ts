import { clone, delay, fail, inDateRange, matchesText, newId, nowIso, paginate } from './data/query';
import { tables, update, type DataTables } from './data/store';
export interface UpdateInvoiceData {
    status?: 'draft' | 'sent' | 'viewed' | 'paid' | 'overdue' | 'cancelled';
    paidDate?: string;
    notes?: string;
    terms?: string;
}

export interface Invoice {
    id: string;
    invoiceNumber: string;
    customerId?: string;
    customerName?: string;
    customerEmail?: string;
    customerAddress?: string;
    items: any[];
    subtotal: number;
    taxAmount: number;
    discountAmount: number;
    total: number;
    status: 'draft' | 'sent' | 'viewed' | 'paid' | 'overdue' | 'cancelled';
    issueDate: string;
    dueDate: string;
    paidDate?: string;
    notes?: string;
    terms?: string;
    createdAt: string;
    updatedAt: string;
}

export interface InvoiceQuery {
    search?: string;
    status?: string;
    customerId?: string;
    startDate?: string;
    endDate?: string;
    minAmount?: number;
    maxAmount?: number;
    page?: number;
    limit?: number;
}

export interface InvoicesResponse {
    invoices: Invoice[];
    total: number;
    page: number;
    totalPages: number;
}

export interface InvoiceStats {
    total: number;
    draft: number;
    sent: number;
    viewed: number;
    paid: number;
    overdue: number;
    cancelled: number;
    totalAmount: number;
    paidAmount: number;
    pendingAmount: number;
    overdueAmount: number;
}

/** Invoices past their due date that are still unpaid are reported as overdue. */
function withStatus(invoice: Invoice): Invoice {
    if (['sent', 'viewed'].includes(invoice.status) && Date.parse(invoice.dueDate) < Date.now()) return { ...invoice, status: 'overdue' };
    return invoice;
}

function findInvoice(data: DataTables, id: string) {
    const invoice = data.invoices.find((item) => item.id === id);
    if (!invoice) fail(404, 'Invoice not found');
    return invoice;
}

class InvoicesService {
    async getInvoices(query: InvoiceQuery = {}): Promise<InvoicesResponse> {
        await delay();
        const rows = tables()
            .invoices.map(withStatus)
            .filter((invoice) => matchesText(query.search, invoice.invoiceNumber, invoice.customerName, invoice.customerEmail) && (!query.status || query.status === 'all' || invoice.status === query.status) && (!query.customerId || invoice.customerId === query.customerId) && (!query.startDate && !query.endDate ? true : inDateRange(invoice.issueDate, query.startDate, query.endDate)) && (query.minAmount === undefined || invoice.total >= Number(query.minAmount)) && (query.maxAmount === undefined || invoice.total <= Number(query.maxAmount)))
            .sort((left, right) => right.issueDate.localeCompare(left.issueDate));
        const page = paginate(rows, query.page, query.limit, 10);
        return {
            invoices: clone(page.rows),
            total: page.total,
            page: page.page,
            totalPages: page.totalPages,
        };
    }

    async getInvoice(id: string): Promise<Invoice> {
        await delay();
        return clone(withStatus(findInvoice(tables(), id)));
    }

    async updateInvoice(id: string, data: UpdateInvoiceData): Promise<Invoice> {
        await delay();
        return update((db) => {
            const invoice = findInvoice(db, id);
            Object.assign(invoice, data, { updatedAt: nowIso() });
            return clone(withStatus(invoice));
        });
    }

    async getInvoiceStats(): Promise<InvoiceStats> {
        await delay();
        const invoices = tables().invoices.map(withStatus);
        const count = (status: Invoice['status']) => invoices.filter((invoice) => invoice.status === status).length;
        const amount = (rows: Invoice[]) => rows.reduce((total, invoice) => total + Number(invoice.total), 0);
        return {
            total: invoices.length,
            draft: count('draft'),
            sent: count('sent'),
            viewed: count('viewed'),
            paid: count('paid'),
            overdue: count('overdue'),
            cancelled: count('cancelled'),
            totalAmount: amount(invoices),
            paidAmount: amount(invoices.filter((invoice) => invoice.status === 'paid')),
            pendingAmount: amount(invoices.filter((invoice) => ['draft', 'sent', 'viewed'].includes(invoice.status))),
            overdueAmount: amount(invoices.filter((invoice) => invoice.status === 'overdue')),
        };
    }

    async getOverdueInvoices(): Promise<Invoice[]> {
        await delay();
        return clone(
            tables()
                .invoices.map(withStatus)
                .filter((invoice) => invoice.status === 'overdue')
        );
    }

    async createFromOrder(orderId: string): Promise<Invoice> {
        await delay();
        return update((db) => {
            const order = db.orders.find((item) => item.id === orderId);
            if (!order) fail(404, 'Order not found');
            const existing = db.invoices.find((invoice) => invoice.orderId === orderId);
            if (existing) return clone(existing);
            const highest = db.invoices.reduce((max, invoice) => Math.max(max, Number(invoice.invoiceNumber.replace(/\D/g, '')) || 0), 3000);
            const now = nowIso();
            const paid = order.paymentStatus === 'paid';
            const invoice = {
                id: newId('invc'),
                invoiceNumber: `INV-${highest + 1}`,
                orderId: order.id,
                customerId: order.customerId,
                customerName: order.customerName,
                customerEmail: order.customerEmail,
                customerAddress: order.shippingAddress || order.customer?.address,
                items: order.items,
                subtotal: order.subtotal,
                taxAmount: order.taxAmount,
                discountAmount: order.discountAmount,
                total: order.total,
                status: paid ? 'paid' : 'sent',
                issueDate: now,
                dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString(),
                paidDate: paid ? now : undefined,
                notes: `Thank you for shopping with ${db.organization.name}.`,
                terms: 'Payment due within 7 days. Cash, bKash and card accepted.',
                createdAt: now,
                updatedAt: now,
            } satisfies Invoice & { orderId: string };
            db.invoices.push(invoice);
            return clone(invoice);
        });
    }

    async markAsSent(id: string): Promise<Invoice> {
        return this.updateInvoice(id, { status: 'sent' });
    }

    async markAsPaid(id: string): Promise<Invoice> {
        return this.updateInvoice(id, { status: 'paid', paidDate: nowIso() });
    }
}

export const invoicesService = new InvoicesService();
