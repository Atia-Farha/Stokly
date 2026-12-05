'use client';

import type * as React from 'react';
import { toast as sonner } from 'sonner';

/**
 * Keeps the shadcn `useToast()` API used across the app, but renders through
 * the single sonner <Toaster /> mounted in the root layout.
 */
type ToastInput = {
    title?: React.ReactNode;
    description?: React.ReactNode;
    variant?: 'default' | 'destructive' | string;
    duration?: number;
    action?: React.ReactNode;
};

function toast({ title, description, variant, duration }: ToastInput) {
    const message = title ?? description ?? '';
    const options = {
        description: title ? description : undefined,
        duration,
    };
    const id = variant === 'destructive' ? sonner.error(message as string, options) : sonner(message as string, options);
    return {
        id: String(id),
        dismiss: () => sonner.dismiss(id),
        update: (next: ToastInput) => toast(next),
    };
}

// One object for the whole app: pages list `toast` as an effect dependency,
// so its identity must never change between renders.
const toastApi = Object.freeze({
    toast,
    dismiss: (toastId?: string) => sonner.dismiss(toastId),
    toasts: [] as never[],
});

function useToast() {
    return toastApi;
}

export { useToast, toast };
