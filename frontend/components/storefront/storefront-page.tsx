'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PublicStore } from './public-store';
import { loadStorefront, type StorefrontLoad } from '@/lib/storefront-routing';

/**
 * Public storefront page. Data is resolved in the browser so that pages
 * published from the website builder and stock changes show up immediately.
 */
export function StorefrontPage({ slug, path }: { slug: string; path: string[] }) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [result, setResult] = useState<StorefrontLoad | null>(null);
    const pathKey = path.join('/');
    const searchKey = searchParams.toString();

    useEffect(() => {
        let active = true;
        const search = Object.fromEntries(new URLSearchParams(searchKey).entries());
        loadStorefront(slug, pathKey ? pathKey.split('/') : [], search).then((next) => {
            if (!active) return;
            if (next.kind === 'redirect') router.replace(next.to);
            else setResult(next);
        });
        return () => {
            active = false;
        };
    }, [slug, pathKey, searchKey, router]);

    if (!result) return <StoreLoading />;
    if (result.kind === 'notFound') return <StoreState state="not_found" />;
    if (result.kind === 'state') return <StoreState state={result.state} />;
    if (result.kind !== 'ok') return <StoreLoading />;

    const { view } = result;
    const structured = view.product
        ? {
              '@context': 'https://schema.org',
              '@type': 'Product',
              name: (view.locale === 'bn' && view.product.nameBn) || view.product.name,
              image: view.product.image,
              description: (view.locale === 'bn' && view.product.descriptionBn) || view.product.description,
              offers: {
                  '@type': 'Offer',
                  priceCurrency: 'BDT',
                  price: view.product.price,
                  availability: view.product.available ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
              },
          }
        : null;
    return (
        <>
            {structured && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, '\\u003c') }} />}
            <PublicStore site={view.site} products={view.products} product={view.product} locale={view.locale} path={view.path} customDocument={view.customDocument} />
        </>
    );
}

function StoreLoading() {
    return (
        <main className="min-h-screen bg-white" aria-busy="true">
            <div className="flex items-center justify-between border-b px-5 py-4">
                <div className="h-6 w-40 animate-pulse rounded bg-slate-200" />
                <div className="h-5 w-24 animate-pulse rounded bg-slate-200" />
            </div>
            <div className="mx-auto max-w-7xl space-y-6 px-6 py-16">
                <div className="h-10 w-2/3 animate-pulse rounded bg-slate-200" />
                <div className="h-5 w-1/2 animate-pulse rounded bg-slate-100" />
                <div className="grid grid-cols-2 gap-4 pt-6 md:grid-cols-4">
                    {Array.from({ length: 8 }, (_, index) => (
                        <div key={index} className="aspect-square animate-pulse rounded-xl bg-slate-100" />
                    ))}
                </div>
            </div>
        </main>
    );
}

function StoreState({ state }: { state?: string }) {
    const copy = state === 'coming_soon' ? ['Coming soon', 'This shop is getting ready to open online.'] : state === 'closed' ? ['Shop temporarily closed', 'Please check back later.'] : state === 'suspended' ? ['Shop unavailable', 'This storefront is temporarily unavailable.'] : ['Storefront not found', 'Check the address and try again.'];
    return (
        <main className="grid min-h-screen place-content-center bg-slate-50 p-6 text-center">
            <h1 className="text-4xl font-black">{copy[0]}</h1>
            <p className="mt-4 text-slate-600">{copy[1]}</p>
        </main>
    );
}
