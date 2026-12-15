import * as React from 'react';
import { ActivityIndicator, Pressable, type PressableProps } from 'react-native';
import * as Slot from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { uiColors } from '@/lib/theme';
import { TextClassContext } from '@/components/ui/text';

const buttonVariants = cva(
  'group flex flex-row items-center justify-center rounded-xl border border-transparent web:ring-offset-background web:focus-visible:outline-none web:focus-visible:ring-2 web:focus-visible:ring-ring web:focus-visible:ring-offset-2 active:opacity-90',
  {
    variants: {
      variant: {
        default: 'bg-primary web:hover:opacity-90',
        navy: 'bg-navy web:hover:opacity-90',
        destructive: 'bg-destructive web:hover:opacity-90',
        success: 'bg-success web:hover:opacity-90',
        warning: 'bg-warning web:hover:opacity-90',
        outline: 'border-input bg-background web:hover:bg-accent',
        secondary: 'bg-secondary web:hover:opacity-80',
        ghost: 'bg-transparent web:hover:bg-accent',
        link: 'bg-transparent',
      },
      size: {
        default: 'h-12 px-5 py-2.5',
        sm: 'h-10 px-3.5 py-2',
        lg: 'h-14 px-6 py-3',
        icon: 'h-10 w-10',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

const buttonTextVariants = cva('text-sm font-semibold web:whitespace-nowrap', {
  variants: {
    variant: {
      default: 'text-primary-foreground',
      navy: 'text-white',
      destructive: 'text-destructive-foreground',
      success: 'text-success-foreground',
      warning: 'text-warning-foreground',
      outline: 'text-foreground',
      secondary: 'text-secondary-foreground',
      ghost: 'text-foreground',
      link: 'text-primary underline',
    },
    size: {
      default: 'text-sm',
      sm: 'text-xs',
      lg: 'text-base',
      icon: 'text-sm',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

type ButtonProps = PressableProps &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  };

const Button = React.forwardRef<React.ElementRef<typeof Pressable>, ButtonProps>(
  ({ asChild = false, className, variant, size, loading = false, disabled, children, ...props }, ref) => {
    const Comp = asChild ? Slot.Pressable : Pressable;
    const isLightSpinner =
      variant !== 'outline' &&
      variant !== 'ghost' &&
      variant !== 'link' &&
      variant !== 'secondary';

    return (
      <TextClassContext.Provider value={buttonTextVariants({ variant, size })}>
        <Comp
          ref={ref}
          disabled={disabled || loading}
          className={cn(
            buttonVariants({ variant, size }),
            (disabled || loading) && 'opacity-50',
            className
          )}
          {...props}
        >
          {loading ? (
            <ActivityIndicator
              size="small"
              color={isLightSpinner ? uiColors.white : uiColors.primary}
            />
          ) : (
            children
          )}
        </Comp>
      </TextClassContext.Provider>
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonTextVariants, buttonVariants };
export type { ButtonProps };
