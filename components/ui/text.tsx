import * as React from 'react';
import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import * as Slot from '@rn-primitives/slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const TextClassContext = React.createContext<string | undefined>(undefined);

const textVariants = cva('text-foreground web:select-text', {
  variants: {
    variant: {
      default: 'text-base',
      title: 'text-2xl font-bold',
      h1: 'text-3xl font-bold tracking-tight',
      h2: 'text-2xl font-semibold tracking-tight',
      h3: 'text-lg font-semibold',
      subtitle: 'text-lg font-medium',
      muted: 'text-sm text-muted-foreground',
      label: 'text-sm font-medium',
      small: 'text-xs',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

type TextProps = RNTextProps &
  VariantProps<typeof textVariants> & {
    asChild?: boolean;
  };

const Text = React.forwardRef<React.ElementRef<typeof RNText>, TextProps>(
  ({ asChild = false, className, variant, ...props }, ref) => {
    const textClass = React.useContext(TextClassContext);
    const Comp = asChild ? Slot.Text : RNText;
    return (
      <Comp
        ref={ref}
        className={cn(textVariants({ variant }), textClass, className)}
        {...props}
      />
    );
  }
);
Text.displayName = 'Text';

export { Text, TextClassContext, textVariants };
export type { TextProps };
