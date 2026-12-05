import { clone, delay, fail, newId, nowIso } from './data/query';
import { tables, update } from './data/store';
import { SmsBalanceStatus, SmsUsageStats, PublicSmsSettings, PurchaseSmsRequest, PurchaseSmsResponse, SendSmsRequest, SendSmsResponse } from './types';

const smsParts = (message: string) => Math.max(1, Math.ceil(message.length / (/[^\x00-\x7F]/.test(message) ? 70 : 160)));

export const smsService = {
    // Balance Management
    async getBalanceStatus(): Promise<SmsBalanceStatus> {
        await delay();
        const balance = tables().sms.balance.balance;
        const status = balance <= 50 ? 'critical' : balance <= 200 ? 'low' : 'healthy';
        return {
            balance,
            status,
            message: status === 'healthy' ? `You have ${balance} SMS credits available.` : status === 'low' ? `Only ${balance} SMS credits left. Consider buying more.` : `Almost out of SMS credits (${balance} left).`,
        };
    },

    // SMS Usage Statistics
    async getSmsUsageStats(): Promise<SmsUsageStats> {
        await delay();
        const { logs, balance } = tables().sms;
        const now = new Date();
        const sent = logs.filter((log) => log.status !== 'failed');
        const sameDay = (value: string) => new Date(value).toDateString() === now.toDateString();
        const sameMonth = (value: string) => {
            const date = new Date(value);
            return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
        };
        return {
            todaySent: sent.filter((log) => sameDay(log.createdAt)).length,
            monthlySent: sent.filter((log) => sameMonth(log.createdAt)).length,
            totalSent: balance.totalUsed,
            balance: balance.balance,
        };
    },

    // SMS purchase: recorded locally and confirmed immediately (no payment gateway in this build).
    async initiatePurchase(purchaseData: PurchaseSmsRequest): Promise<PurchaseSmsResponse> {
        await delay(400);
        const settings = tables().sms.settings;
        const smsCount = purchaseData.type === 'by_amount' ? Math.floor(Number(purchaseData.amount || 0) / settings.pricePerSms) : Math.floor(Number(purchaseData.smsCount || 0));
        if (smsCount < settings.minimumPurchase) fail(400, `Buy at least ${settings.minimumPurchase} SMS`);
        if (smsCount > settings.maximumPurchase) fail(400, `You can buy up to ${settings.maximumPurchase} SMS at once`);
        const totalAmount = Math.round(smsCount * settings.pricePerSms * 100) / 100;
        const method = purchaseData.paymentMethod || 'bkash';
        const pkg = update((db) => {
            const now = nowIso();
            const item = {
                id: newId('smspkg'),
                packageNumber: `SMS-${7000 + db.sms.packages.length + 1}`,
                smsCount,
                totalAmount,
                pricePerSms: settings.pricePerSms,
                status: 'completed' as const,
                notes: purchaseData.notes || `${method === 'bkash' ? 'bKash' : 'SSLCommerz'} payment`,
                organizationId: db.organization.id,
                bkashPaymentId: method === 'bkash' ? newId('TRX') : undefined,
                createdAt: now,
                updatedAt: now,
            };
            db.sms.packages.push(item);
            db.sms.balance.balance += smsCount;
            db.sms.balance.totalPurchased += smsCount;
            db.sms.balance.totalSpent += totalAmount;
            db.sms.balance.updatedAt = now;
            return item;
        });
        const confirmation = `/payments/success?paymentID=${pkg.id}&status=success&paymentMethod=${method}`;
        return {
            packageId: pkg.id,
            smsCount,
            totalAmount,
            pricePerSms: settings.pricePerSms,
            ...(method === 'sslcommerz' ? { sslcommerzPaymentUrl: confirmation } : { bkashPaymentUrl: confirmation }),
        };
    },

    async completePurchase(
        packageId: string,
        _paymentId: string
    ): Promise<{
        success: boolean;
        smsAdded: number;
        newBalance: number;
    }> {
        await delay();
        const data = tables();
        const pkg = data.sms.packages.find((item) => item.id === packageId);
        if (!pkg) fail(404, 'SMS package not found');
        return { success: true, smsAdded: pkg.smsCount, newBalance: data.sms.balance.balance };
    },

    // SMS sending: logged locally, nothing leaves the browser.
    async sendSms(smsData: SendSmsRequest): Promise<SendSmsResponse> {
        await delay(300);
        if (!smsData.recipient?.trim()) fail(400, 'Enter a recipient phone number');
        if (!smsData.message?.trim()) fail(400, 'Write a message first');
        return update((db) => {
            const parts = smsParts(smsData.message);
            if (db.sms.balance.balance < parts) fail(402, 'Not enough SMS credits. Buy more to continue.');
            const now = nowIso();
            const log = {
                id: newId('sms'),
                recipient: smsData.recipient,
                recipientName: smsData.recipientName,
                message: smsData.message,
                type: (smsData.type as 'promotional' | 'transactional' | 'otp' | 'reminder') || 'transactional',
                status: 'delivered' as const,
                cost: parts * db.sms.settings.pricePerSms,
                gateway: smsData.gateway || 'bulksmsbd',
                deliveredAt: now,
                organizationId: db.organization.id,
                createdAt: now,
                updatedAt: now,
            };
            db.sms.logs.push(log);
            db.sms.balance.balance -= parts;
            db.sms.balance.totalUsed += parts;
            db.sms.balance.updatedAt = now;
            return {
                success: true,
                messageId: log.id,
                cost: log.cost,
                remainingBalance: db.sms.balance.balance,
            };
        });
    },

    // Settings
    async getPublicSmsSettings(): Promise<PublicSmsSettings> {
        await delay(60);
        return clone(tables().sms.settings);
    },

    // Helper functions for UI
    formatCurrency(amount: number): string {
        return new Intl.NumberFormat('en-BD', {
            style: 'currency',
            currency: 'BDT',
            minimumFractionDigits: 2,
        }).format(amount);
    },

    formatPhoneNumber(phone: string): string {
        // Add basic phone number formatting for Bangladesh
        if (phone.startsWith('+880')) {
            return phone;
        }
        if (phone.startsWith('880')) {
            return `+${phone}`;
        }
        if (phone.startsWith('01')) {
            return `+880${phone.substring(1)}`;
        }
        return phone;
    },

    validatePhoneNumber(phone: string): boolean {
        // Basic validation for Bangladesh phone numbers
        const cleanPhone = phone.replace(/\D/g, '');
        return /^(880|01)[13-9]\d{8}$/.test(cleanPhone);
    },

    calculateSmsCount(message: string): number {
        return Math.ceil(message.length / (/[^\x00-\x7F]/.test(message) ? 70 : 160));
    },
};
