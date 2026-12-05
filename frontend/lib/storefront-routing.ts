import { storefrontService } from './storefront-service';
import type { Locale, StorefrontDocument, StorefrontProduct, StorefrontSite } from './storefront-types';

export type StorefrontView = {
    site: StorefrontSite;
    products: StorefrontProduct[];
    product?: StorefrontProduct;
    locale: Locale;
    path: string[];
    customDocument?: StorefrontDocument;
    customPage?: Awaited<ReturnType<typeof storefrontService.publicPage>>;
};

export type StorefrontLoad = { kind: 'ok'; view: StorefrontView } | { kind: 'state'; state: NonNullable<StorefrontSite['state']> } | { kind: 'redirect'; to: string } | { kind: 'notFound' };

const ROUTES = new Set(['home', 'products', 'pages', 'cart', 'checkout', 'order', 'catalog', 'product', 'confirmation']);

/**
 * Resolve a public storefront URL (`/store/<slug>/<...path>`) into what the page should show.
 * Runs in the browser for the store pages and on the server for metadata.
 */
export async function loadStorefront(slug: string, raw: string[] = [], search: Record<string, string | string[] | undefined> = {}): Promise<StorefrontLoad> {
    const locale: Locale = raw[0] === 'bn' ? 'bn' : 'en';
    const path = locale === 'bn' ? raw.slice(1) : raw;
    const page = path[0] || 'home';
    let site: StorefrontSite;
    try {
        site = await storefrontService.publicSite(slug);
    } catch {
        return { kind: 'notFound' };
    }
    if (site.state && site.state !== 'live') return { kind: 'state', state: site.state };
    if (locale === 'bn' && !site.enabledLocales.includes('bn')) return { kind: 'notFound' };

    let products: StorefrontProduct[] = [];
    let product: StorefrontProduct | undefined;
    let customPage: StorefrontView['customPage'];
    if (page === 'pages') {
        if (path.length !== 2) return { kind: 'notFound' };
        try {
            customPage = await storefrontService.publicPage(slug, path[1]);
        } catch {
            return { kind: 'notFound' };
        }
        if (customPage.redirectTo)
            return {
                kind: 'redirect',
                to: `/store/${slug}${locale === 'bn' ? '/bn' : ''}/${customPage.redirectTo}`,
            };
        if (!customPage.document || (locale === 'bn' && !customPage.enabledLocales?.includes('bn'))) return { kind: 'notFound' };
    } else if (!ROUTES.has(page)) return { kind: 'notFound' };

    const productRoute = page === 'product' || (page === 'products' && !!path[1]);
    const catalogRoute = page === 'catalog' || (page === 'products' && !path[1]);
    if ((productRoute && !path[1]) || path.length > (productRoute || page === 'order' ? 2 : 1)) return { kind: 'notFound' };

    if (page === 'home' || customPage) {
        const productSection = (customPage?.document || site.document)?.sections.find((section) => section.visible && section.type === 'productGrid');
        products = (
            await storefrontService.products(slug, {
                limit: productSection?.content.productLimit || 24,
                sort: productSection?.content.productSort || 'newest',
            })
        ).data;
    }
    if (catalogRoute) {
        const value = (key: string) => (typeof search[key] === 'string' ? (search[key] as string) : undefined);
        products = (
            await storefrontService.products(slug, {
                page: value('page') || 1,
                limit: 24,
                category: value('category'),
                search: value('query'),
                sort: value('sort'),
            })
        ).data;
    }
    if (productRoute) {
        try {
            product = await storefrontService.product(slug, path[1]);
        } catch {
            return { kind: 'notFound' };
        }
    }
    return {
        kind: 'ok',
        view: {
            site,
            products,
            product,
            locale,
            path: catalogRoute ? ['products'] : productRoute ? ['products', path[1]] : path,
            customDocument: customPage?.document,
            customPage,
        },
    };
}
