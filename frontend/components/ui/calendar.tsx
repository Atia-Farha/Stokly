'use client';

import * as React from 'react';
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker, getDefaultClassNames } from 'react-day-picker';

import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';

export type CalendarProps = React.ComponentProps<typeof DayPicker>;

function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
    const defaults = getDefaultClassNames();

    return (
        <DayPicker
            showOutsideDays={showOutsideDays}
            className={cn('p-3', className)}
            classNames={{
                root: cn('w-fit', defaults.root),
                months: 'relative flex flex-col gap-4 sm:flex-row',
                month: 'flex w-full flex-col gap-4',
                nav: 'absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1',
                button_previous: cn(buttonVariants({ variant: 'outline' }), 'size-7 bg-transparent p-0 opacity-60 hover:opacity-100 aria-disabled:opacity-30'),
                button_next: cn(buttonVariants({ variant: 'outline' }), 'size-7 bg-transparent p-0 opacity-60 hover:opacity-100 aria-disabled:opacity-30'),
                month_caption: 'flex h-7 w-full items-center justify-center px-8',
                caption_label: 'text-sm font-medium',
                month_grid: 'w-full border-collapse',
                weekdays: 'flex',
                weekday: 'w-9 select-none rounded-md text-[0.8rem] font-normal text-muted-foreground',
                week: 'mt-2 flex w-full',
                day: 'relative size-9 p-0 text-center text-sm focus-within:z-20',
                day_button: cn(buttonVariants({ variant: 'ghost' }), 'size-9 p-0 font-normal aria-selected:opacity-100'),
                selected: '[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:hover:bg-primary [&>button]:hover:text-primary-foreground rounded-md',
                today: '[&>button]:bg-accent [&>button]:text-accent-foreground rounded-md',
                outside: 'text-muted-foreground opacity-60',
                disabled: 'text-muted-foreground opacity-50',
                range_middle: '[&>button]:bg-accent [&>button]:text-accent-foreground',
                hidden: 'invisible',
                ...classNames,
            }}
            components={{
                Chevron: ({ orientation, className: chevronClassName }) => {
                    const Icon = orientation === 'left' ? ChevronLeft : orientation === 'right' ? ChevronRight : ChevronDown;
                    return <Icon className={cn('size-4', chevronClassName)} />;
                },
            }}
            {...props}
        />
    );
}
Calendar.displayName = 'Calendar';

export { Calendar };
