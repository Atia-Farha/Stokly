import { clone, delay, fail, inDateRange, matchesText, newId, nowIso, paginate } from './data/query';
import { tables, update } from './data/store';
export interface CreateExpenseData {
    title: string;
    description?: string;
    amount: number;
    category: 'office_supplies' | 'rent' | 'utilities' | 'marketing' | 'travel' | 'meals' | 'equipment' | 'software' | 'professional_services' | 'inventory' | 'shipping' | 'taxes' | 'insurance' | 'other';
    expenseDate: string;
    vendor?: string;
    receiptUrl?: string;
    paymentMethod?: string;
    reference?: string;
    notes?: string;
}

export interface UpdateExpenseData {
    title?: string;
    description?: string;
    amount?: number;
    category?: 'office_supplies' | 'rent' | 'utilities' | 'marketing' | 'travel' | 'meals' | 'equipment' | 'software' | 'professional_services' | 'inventory' | 'shipping' | 'taxes' | 'insurance' | 'other';
    expenseDate?: string;
    vendor?: string;
    receiptUrl?: string;
    paymentMethod?: string;
    reference?: string;
    notes?: string;
}

export interface Expense {
    id: string;
    title: string;
    description?: string;
    amount: number;
    category: string;
    expenseDate: string;
    vendor?: string;
    receiptUrl?: string;
    paymentMethod?: string;
    reference?: string;
    notes?: string;
    createdAt: string;
    updatedAt: string;
}

export interface ExpenseQuery {
    search?: string;
    category?: string;
    vendor?: string;
    startDate?: string;
    endDate?: string;
    minAmount?: number;
    maxAmount?: number;
    page?: number;
    limit?: number;
}

export interface ExpensesResponse {
    expenses: Expense[];
    total: number;
    page: number;
    totalPages: number;
}

export interface ExpenseStats {
    total: number;
    totalAmount: number;
    currentMonthAmount: number;
    averageAmount: number;
    categoriesBreakdown: any[];
}

export interface MonthlyExpenses {
    year: number;
    data: Array<{
        month: number;
        monthName: string;
        amount: number;
        count: number;
    }>;
    totalAmount: number;
    totalCount: number;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function categoryBreakdown(expenses: Expense[]) {
    const total = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
    const map = new Map<string, { category: string; amount: number; count: number }>();
    for (const expense of expenses) {
        const entry = map.get(expense.category) || { category: expense.category, amount: 0, count: 0 };
        entry.amount += Number(expense.amount);
        entry.count += 1;
        map.set(expense.category, entry);
    }
    return [...map.values()]
        .sort((left, right) => right.amount - left.amount)
        .map((entry) => ({
            ...entry,
            total: entry.amount,
            percentage: total ? Math.round((entry.amount / total) * 1000) / 10 : 0,
        }));
}

class ExpensesService {
    async createExpense(data: CreateExpenseData): Promise<Expense> {
        await delay();
        return update((db) => {
            const now = nowIso();
            const expense: Expense = {
                id: newId('exp'),
                ...data,
                amount: Number(data.amount),
                createdAt: now,
                updatedAt: now,
            };
            db.expenses.push(expense);
            return clone(expense);
        });
    }

    async getExpenses(query: ExpenseQuery = {}): Promise<ExpensesResponse> {
        await delay();
        const rows = tables()
            .expenses.filter((expense) => matchesText(query.search, expense.title, expense.vendor, expense.description, expense.reference) && (!query.category || query.category === 'all' || expense.category === query.category) && (!query.vendor || expense.vendor === query.vendor) && (!query.startDate && !query.endDate ? true : inDateRange(expense.expenseDate, query.startDate, query.endDate)) && (query.minAmount === undefined || expense.amount >= Number(query.minAmount)) && (query.maxAmount === undefined || expense.amount <= Number(query.maxAmount)))
            .sort((left, right) => right.expenseDate.localeCompare(left.expenseDate));
        const page = paginate(rows, query.page, query.limit, 10);
        return {
            expenses: clone(page.rows),
            total: page.total,
            page: page.page,
            totalPages: page.totalPages,
        };
    }

    async getExpense(id: string): Promise<Expense> {
        await delay();
        const expense = tables().expenses.find((item) => item.id === id);
        if (!expense) fail(404, 'Expense not found');
        return clone(expense);
    }

    async updateExpense(id: string, data: UpdateExpenseData): Promise<Expense> {
        await delay();
        return update((db) => {
            const expense = db.expenses.find((item) => item.id === id);
            if (!expense) fail(404, 'Expense not found');
            Object.assign(expense, data, data.amount !== undefined ? { amount: Number(data.amount) } : {}, { updatedAt: nowIso() });
            return clone(expense);
        });
    }

    async deleteExpense(id: string): Promise<void> {
        await delay();
        update((db) => {
            db.expenses = db.expenses.filter((expense) => expense.id !== id);
        });
    }

    async getExpenseStats(): Promise<ExpenseStats> {
        await delay();
        const expenses = tables().expenses;
        const now = new Date();
        const totalAmount = expenses.reduce((sum, expense) => sum + Number(expense.amount), 0);
        const currentMonthAmount = expenses
            .filter((expense) => {
                const date = new Date(expense.expenseDate);
                return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
            })
            .reduce((sum, expense) => sum + Number(expense.amount), 0);
        return {
            total: expenses.length,
            totalAmount,
            currentMonthAmount,
            averageAmount: expenses.length ? Math.round(totalAmount / expenses.length) : 0,
            categoriesBreakdown: categoryBreakdown(expenses),
        };
    }

    async getExpensesByCategory(): Promise<any[]> {
        await delay();
        return categoryBreakdown(tables().expenses);
    }

    async getMonthlyExpenses(year = new Date().getFullYear()): Promise<MonthlyExpenses> {
        await delay();
        const rows = tables().expenses.filter((expense) => new Date(expense.expenseDate).getFullYear() === Number(year));
        const data = MONTHS.map((monthName, index) => {
            const monthRows = rows.filter((expense) => new Date(expense.expenseDate).getMonth() === index);
            return {
                month: index + 1,
                monthName,
                amount: monthRows.reduce((sum, expense) => sum + Number(expense.amount), 0),
                count: monthRows.length,
            };
        });
        return {
            year: Number(year),
            data,
            totalAmount: data.reduce((sum, month) => sum + month.amount, 0),
            totalCount: rows.length,
        };
    }
}

export const expensesService = new ExpensesService();
