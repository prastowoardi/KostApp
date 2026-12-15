import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import { uiColors } from '@/lib/theme';
import { cn } from '@/lib/utils';

export default function LoadingSpinner({
    size = 36,
    color = uiColors.primary,
    label = '',
    style,
    className,
}) {
    const spinAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const spinLoop = Animated.loop(
            Animated.timing(spinAnim, {
                toValue: 1,
                duration: 900,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        );
        spinLoop.start();
        return () => spinLoop.stop();
    }, [spinAnim]);

    const spin = spinAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
    });

    const borderWidth = Math.max(2.5, Math.round(size * 0.08));

    return (
        <View style={style} className={cn('items-center justify-center p-2', className)}>
            <View style={{ width: size, height: size }} className="items-center justify-center">
                <View
                    style={{
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                        borderWidth,
                    }}
                    className="absolute border-border"
                />
                <Animated.View
                    style={{
                        position: 'absolute',
                        width: size,
                        height: size,
                        borderRadius: size / 2,
                        borderWidth,
                        borderColor: 'transparent',
                        borderTopColor: color,
                        borderRightColor: color,
                        transform: [{ rotate: spin }],
                    }}
                />
            </View>
            {Boolean(label) && (
                <Text className="mt-2 text-xs font-medium text-muted-foreground">{label}</Text>
            )}
        </View>
    );
}
