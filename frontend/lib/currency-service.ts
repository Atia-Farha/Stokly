import { clone, delay } from './data/query';
import { tables, update } from './data/store';
export interface Currency {
    code: string;
    currency: string;
    country: string;
    symbol: string;
}

export interface UserCurrency {
    currencyCode: string;
    currencySymbol: string;
    currencyName: string;
}

class CurrencyService {
    async getAllCurrencies(): Promise<Currency[]> {
        await delay(60);
        return clone(tables().currency.all);
    }

    async getPopularCurrencies(): Promise<Currency[]> {
        await delay(60);
        const { all, popular } = tables().currency;
        return clone(popular.map((code) => all.find((currency) => currency.code === code)).filter(Boolean) as Currency[]);
    }

    async getUserCurrency(): Promise<UserCurrency> {
        await delay(40);
        return clone(tables().currency.user);
    }

    async updateUserCurrency(currency: UserCurrency): Promise<UserCurrency> {
        await delay();
        return update((db) => {
            db.currency.user = { ...currency };
            return clone(db.currency.user);
        });
    }

    // Utility method to format currency amounts
    formatCurrency(amount: number, currencySymbol: string = '৳'): string {
        return `${currencySymbol}${amount.toLocaleString()}`;
    }

    // Get currency symbol by code from the bundled currency list
    getCurrencySymbol(currencyCode: string): string {
        return tables().currency.all.find((currency) => currency.code === currencyCode)?.symbol || currencyCode;
    }
}

export const currencyService = new CurrencyService();
