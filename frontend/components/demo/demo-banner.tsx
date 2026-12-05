'use client';

import { useEffect, useState } from 'react';
import { useLocale } from 'next-intl';
import { Info, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { resetDemoData } from '@/lib/data/store';

const DISMISS_KEY = 'stokly-demo-banner-dismissed';

export function resetDemoAndReload() {
    if (!confirm('Reset the demo? Products, sales, orders and website edits made in this browser will be replaced with the original sample data.')) return;
    resetDemoData();
    window.location.assign('/dashboard');
}

const COPY = {
    en: {
        title: 'Demo mode.',
        body: 'You are exploring a sample shop. Changes are saved only in this browser.',
        reset: 'Reset demo data',
        short: 'Reset',
        dismiss: 'Dismiss demo notice',
    },
    bn: {
        title: 'ডেমো মোড।',
        body: 'আপনি একটি নমুনা দোকান দেখছেন। পরিবর্তনগুলো শুধু এই ব্রাউজারে সংরক্ষিত থাকে।',
        reset: 'ডেমো ডেটা রিসেট',
        short: 'রিসেট',
        dismiss: 'ডেমো নোটিশ বন্ধ করুন',
    },
};

/** Explains that this build runs on sample data kept in the browser. */
export function DemoBanner() {
    const copy = COPY[useLocale() === 'bn' ? 'bn' : 'en'];
    const [hidden, setHidden] = useState(true);
    useEffect(() => setHidden(sessionStorage.getItem(DISMISS_KEY) === '1'), []);
    if (hidden) return null;
    return (
        <div role="status" className="flex items-center gap-3 border-b bg-accent/60 px-4 py-2 text-sm text-accent-foreground md:px-6">
            <Info className="size-4 shrink-0" aria-hidden="true" />
            <p className="min-w-0 flex-1">
                <span className="font-semibold">{copy.title}</span> {copy.body}
            </p>
            <Button variant="ghost" size="sm" className="h-8 shrink-0" onClick={resetDemoAndReload}>
                <RotateCcw className="mr-1.5 size-3.5" />
                <span className="hidden sm:inline">{copy.reset}</span>
                <span className="sm:hidden">{copy.short}</span>
            </Button>
            <Button
                variant="ghost"
                size="icon"
                className="size-8 shrink-0"
                aria-label={copy.dismiss}
                onClick={() => {
                    sessionStorage.setItem(DISMISS_KEY, '1');
                    setHidden(true);
                }}
            >
                <X className="size-4" />
            </Button>
        </div>
    );
}
