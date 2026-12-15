import * as React from 'react';
import { View, type ViewProps } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { TextClassContext } from '@/components/ui/text';

const badgeVariants = cva('flex flex-row items-center rounded-full px-2.5 py-1', {
  variants: {
    variant: {
      default: 'bg-primary',
      secondary: 'bg-secondary',
      destructive: 'bg-destructive',
      success: 'bg-success',
      warning: 'bg-warning',
      softPrimary: 'border border-blue-200 bg-accent',
      softSuccess: 'border border-emerald-200 bg-emerald-50',
      softWarning: 'border border-amber-200 bg-amber-50',
      softDestructive: 'border border-red-200 bg-red-50',
      outline: 'border border-border bg-transparent',
      muted: 'bg-muted',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const badgeTextVariants = cva('text-[11px] font-bold', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      secondary: 'text-secondary-foreground',
      destructive: 'text-destructive-foreground',
      success: 'text-success-foreground',
      warning: 'text-warning-foreground',
      softPrimary: 'text-accent-foreground',
      softSuccess: 'text-emerald-700',
      softWarning: 'text-amber-700',
      softDestructive: 'text-red-700',
      outline: 'text-foreground',
      muted: 'text-muted-foreground',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

type BadgeProps = ViewProps & VariantProps<typeof badgeVariants>;

const Badge = React.forwardRef<React.ElementRef<typeof View>, BadgeProps>(
  ({ className, variant, ...props }, ref) => (
    <TextClassContext.Provider value={badgeTextVariants({ variant })}>
      <View ref={ref} className={cn(badgeVariants({ variant }), className)} {...props} />
    </TextClassContext.Provider>
  )
);
Badge.displayName = 'Badge';

export { Badge, badgeTextVariants, badgeVariants };
export type { BadgeProps };
