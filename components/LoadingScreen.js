import '@/lib/nativewindInterop';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { uiColors } from '@/lib/theme';
import { cn } from '@/lib/utils';

export default function LoadingScreen({
    title = '',
    message = 'Memuat data...',
    icon = 'sync-outline',
    fullscreen = true,
    transparent = false,
}) {
    const spinAnim = useRef(new Animated.Value(0)).current;
    const pulseAnim = useRef(new Animated.Value(1)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 350,
            useNativeDriver: true,
        }).start();

        const spinLoop = Animated.loop(
            Animated.timing(spinAnim, {
                toValue: 1,
                duration: 1200,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        );

        const pulseLoop = Animated.loop(
            Animated.sequence([
                Animated.timing(pulseAnim, {
                    toValue: 1.18,
                    duration: 800,
                    easing: Easing.inOut(Easing.quad),
                    useNativeDriver: true,
                }),
                Animated.timing(pulseAnim, {
                    toValue: 1,
                    duration: 800,
                    easing: Easing.inOut(Easing.quad),
                    useNativeDriver: true,
                }),
            ])
        );

        spinLoop.start();
        pulseLoop.start();

        return () => {
            spinLoop.stop();
            pulseLoop.stop();
        };
    }, [spinAnim, pulseAnim, fadeAnim]);

    const spin = spinAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['0deg', '360deg'],
    });

    const haloOpacity = pulseAnim.interpolate({
        inputRange: [1, 1.18],
        outputRange: [0.6, 0.15],
    });

    return (
        <Animated.View
            style={[
                { opacity: fadeAnim },
                fullscreen && { flex: 1, width: '100%', minHeight: 300 },
                transparent && { ...StyleSheet.absoluteFillObject, zIndex: 999 },
            ]}
        >
            <View
                className={cn(
                    'flex-1 items-center justify-center bg-background p-5',
                    transparent && 'bg-white/85'
                )}
            >
                <View className="w-[88%] max-w-[360px] items-center justify-center rounded-3xl border border-border bg-card px-8 py-7 shadow-lg shadow-slate-900/10">
                    <View className="relative mb-4 h-[88px] w-[88px] items-center justify-center">
                        <Animated.View
                            style={{
                                position: 'absolute',
                                width: 86,
                                height: 86,
                                borderRadius: 43,
                                backgroundColor: '#dbeafe',
                                transform: [{ scale: pulseAnim }],
                                opacity: haloOpacity,
                            }}
                        />

                        <Animated.View
                            style={{
                                position: 'absolute',
                                width: 78,
                                height: 78,
                                borderRadius: 39,
                                borderWidth: 3.5,
                                borderColor: 'transparent',
                                borderTopColor: uiColors.primary,
                                borderRightColor: '#60a5fa',
                                transform: [{ rotate: spin }],
                            }}
                        />

                        <View className="h-[58px] w-[58px] overflow-hidden rounded-full shadow-md shadow-blue-600/25">
                            <LinearGradient
                                colors={['#1e3a8a', '#2563eb']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                className="flex-1 items-center justify-center"
                            >
                                <Ionicons name={icon} size={28} color="#ffffff" />
                            </LinearGradient>
                        </View>
                    </View>

                    {Boolean(title) && (
                        <Text className="mb-1 text-center text-base font-bold text-foreground">
                            {title}
                        </Text>
                    )}
                    <Text className="text-center text-[13px] font-medium text-muted-foreground">
                        {message}
                    </Text>

                    <View className="mt-3.5 h-[3px] w-16 overflow-hidden rounded-full bg-secondary">
                        <Animated.View
                            style={{
                                flex: 1,
                                backgroundColor: uiColors.primary,
                                borderRadius: 2,
                                transform: [{ scaleX: pulseAnim }],
                            }}
                        />
                    </View>
                </View>
            </View>
        </Animated.View>
    );
}
