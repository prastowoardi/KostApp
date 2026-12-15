import * as React from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { cn } from '@/lib/utils';
import { uiColors } from '@/lib/theme';

const Input = React.forwardRef<React.ElementRef<typeof TextInput>, TextInputProps>(
  ({ className, placeholderTextColor, editable = true, ...props }, ref) => (
    <TextInput
      ref={ref}
      editable={editable}
      placeholderTextColor={placeholderTextColor ?? uiColors.subtleForeground}
      className={cn(
        'h-12 w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-base text-foreground web:focus-visible:outline-none web:focus-visible:ring-2 web:focus-visible:ring-ring',
        !editable && 'opacity-60',
        className
      )}
      {...props}
    />
  )
);
Input.displayName = 'Input';

export { Input };
