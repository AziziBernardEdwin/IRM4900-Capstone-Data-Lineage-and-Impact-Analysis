import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider transition-colors whitespace-nowrap',
  {
    variants: {
      variant: {
        default: 'border-primary/35 bg-primary/15 text-primary',
        secondary: 'border-border bg-secondary text-secondary-foreground',
        destructive: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
        warning: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
        success: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
        teal: 'border-teal-500/35 bg-teal-500/15 text-teal-300',
        violet: 'border-violet-500/35 bg-violet-500/15 text-violet-300',
        outline: 'border-border text-muted-foreground bg-transparent',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
)

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
}
