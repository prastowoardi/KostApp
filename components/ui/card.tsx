import * as React from 'react';
import { Text as RNText, View, type TextProps, type ViewProps } from 'react-native';
import * as Slot from '@rn-primitives/slot';
import { cn } from '@/lib/utils';
import { TextClassContext } from '@/components/ui/text';

const Card = React.forwardRef<
  React.ElementRef<typeof View>,
  ViewProps & { asChild?: boolean }
>(({ className, asChild = false, ...props }, ref) => {
  const Comp: React.ElementType = asChild ? Slot.Pressable : View;
  return (
    <TextClassContext.Provider value="text-card-foreground">
      <Comp
        ref={ref}
        className={cn(
          'rounded-2xl border border-border bg-card shadow-sm shadow-slate-900/5',
          className
        )}
        {...props}
      />
    </TextClassContext.Provider>
  );
});
Card.displayName = 'Card';

const CardHeader = React.forwardRef<React.ElementRef<typeof View>, ViewProps>(
  ({ className, ...props }, ref) => (
    <View ref={ref} className={cn('flex flex-col gap-1.5 p-5', className)} {...props} />
  )
);
CardHeader.displayName = 'CardHeader';

const CardTitle = React.forwardRef<React.ElementRef<typeof RNText>, TextProps>(
  ({ className, ...props }, ref) => (
    <RNText
      ref={ref}
      className={cn('text-lg font-bold leading-snug text-card-foreground', className)}
      {...props}
    />
  )
);
CardTitle.displayName = 'CardTitle';

const CardDescription = React.forwardRef<React.ElementRef<typeof RNText>, TextProps>(
  ({ className, ...props }, ref) => (
    <RNText
      ref={ref}
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
);
CardDescription.displayName = 'CardDescription';

const CardContent = React.forwardRef<React.ElementRef<typeof View>, ViewProps>(
  ({ className, ...props }, ref) => (
    <View ref={ref} className={cn('p-5 pt-0', className)} {...props} />
  )
);
CardContent.displayName = 'CardContent';

const CardFooter = React.forwardRef<React.ElementRef<typeof View>, ViewProps>(
  ({ className, ...props }, ref) => (
    <View ref={ref} className={cn('flex flex-row items-center p-5 pt-0', className)} {...props} />
  )
);
CardFooter.displayName = 'CardFooter';

export { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
