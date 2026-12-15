import React from 'react';
import { Animated, View, type ViewProps } from 'react-native';
import { cn } from '@/lib/utils';
import { uiColors } from '@/lib/theme';

const Skeleton = React.forwardRef<View, ViewProps>(({ className, style, ...props }, ref) => {
  const opacity = React.useRef(new Animated.Value(0.5)).current;

  React.useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 750, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.45, duration: 750, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);

  return (
    <View ref={ref} style={style} className={cn('overflow-hidden rounded-xl', className)} {...props}>
      <Animated.View style={{ opacity, flex: 1, backgroundColor: uiColors.muted }} />
    </View>
  );
});
Skeleton.displayName = 'Skeleton';

export { Skeleton };
