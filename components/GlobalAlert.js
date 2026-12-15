import React, { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
    Animated,
    Easing,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { uiColors } from '@/lib/theme';
import { cn } from '@/lib/utils';

const GlobalAlert = ({
    visible,
    title,
    message,
    type = 'success',
    onClose,
    onConfirm,
    confirmText = 'OK',
    cancelText = 'Batal',
    isConfirmation = false,
}) => {
    const isConfirmMode = isConfirmation || type === 'confirmation';

    const config = {
        success: {
            icon: 'checkmark-circle',
            color: uiColors.success,
            bgClass: 'bg-emerald-50',
            btnClass: 'bg-success',
            haptic: Haptics.NotificationFeedbackType.Success,
        },
        error: {
            icon: 'close-circle',
            color: uiColors.destructive,
            bgClass: 'bg-red-50',
            btnClass: 'bg-destructive',
            haptic: Haptics.NotificationFeedbackType.Error,
        },
        warning: {
            icon: 'warning',
            color: uiColors.warning,
            bgClass: 'bg-amber-50',
            btnClass: 'bg-warning',
            haptic: Haptics.NotificationFeedbackType.Warning,
        },
        info: {
            icon: 'information-circle',
            color: uiColors.primary,
            bgClass: 'bg-accent',
            btnClass: 'bg-primary',
            haptic: Haptics.ImpactFeedbackStyle.Light,
        },
        confirmation: {
            icon: 'help-circle-outline',
            color: uiColors.navyRoyal,
            bgClass: 'bg-accent',
            btnClass: 'bg-navy-royal',
            haptic: Haptics.ImpactFeedbackStyle.Medium,
        },
    };

    const theme = config[type] || config.success;

    const [showModal, setShowModal] = useState(visible);
    const backdropAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.86)).current;
    const translateYAnim = useRef(new Animated.Value(20)).current;
    const iconScaleAnim = useRef(new Animated.Value(0.6)).current;

    useEffect(() => {
        if (visible) {
            setShowModal(true);
            backdropAnim.setValue(0);
            scaleAnim.setValue(0.86);
            translateYAnim.setValue(20);
            iconScaleAnim.setValue(0.6);

            try {
                if (theme.haptic) {
                    if (type === 'confirmation' || type === 'info') {
                        Haptics.impactAsync(theme.haptic).catch(() => {});
                    } else {
                        Haptics.notificationAsync(theme.haptic).catch(() => {});
                    }
                }
            } catch {
                // Ignore fallback
            }

            Animated.parallel([
                Animated.timing(backdropAnim, {
                    toValue: 1,
                    duration: 240,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.spring(scaleAnim, {
                    toValue: 1,
                    friction: 7,
                    tension: 70,
                    useNativeDriver: true,
                }),
                Animated.timing(translateYAnim, {
                    toValue: 0,
                    duration: 240,
                    easing: Easing.out(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.sequence([
                    Animated.delay(80),
                    Animated.spring(iconScaleAnim, {
                        toValue: 1,
                        friction: 4.5,
                        tension: 85,
                        useNativeDriver: true,
                    }),
                ]),
            ]).start();
        } else if (showModal) {
            Animated.parallel([
                Animated.timing(backdropAnim, {
                    toValue: 0,
                    duration: 180,
                    easing: Easing.in(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.timing(scaleAnim, {
                    toValue: 0.9,
                    duration: 180,
                    easing: Easing.in(Easing.cubic),
                    useNativeDriver: true,
                }),
                Animated.timing(translateYAnim, {
                    toValue: 12,
                    duration: 180,
                    easing: Easing.in(Easing.cubic),
                    useNativeDriver: true,
                }),
            ]).start(({ finished }) => {
                if (finished) {
                    setShowModal(false);
                }
            });
        }
    }, [visible, backdropAnim, iconScaleAnim, scaleAnim, showModal, theme.haptic, translateYAnim, type]);

    const renderMessage = (text) => {
        if (!text) return null;
        const parts = text.split(/(\*.*?\*)/g);
        return parts.map((part, index) => {
            if (part.startsWith('*') && part.endsWith('*')) {
                return (
                    <Text key={index} className="font-bold text-slate-800">
                        {part.replace(/\*/g, '')}
                    </Text>
                );
            }
            return part;
        });
    };

    if (!showModal && !visible) {
        return null;
    }

    return (
        <Modal
            transparent
            visible={showModal}
            animationType="none"
            onRequestClose={onClose}
            statusBarTranslucent
        >
            <View className="flex-1 items-center justify-center p-7">
                <TouchableWithoutFeedback onPress={!isConfirmMode ? onClose : null}>
                    <Animated.View
                        style={[
                            StyleSheet.absoluteFillObject,
                            { backgroundColor: 'rgba(15, 23, 42, 0.65)', opacity: backdropAnim },
                        ]}
                    />
                </TouchableWithoutFeedback>

                <Animated.View
                    style={{
                        width: '100%',
                        maxWidth: 420,
                        maxHeight: '90%',
                        transform: [{ translateY: translateYAnim }, { scale: scaleAnim }],
                    }}
                >
                    <View className="w-full items-center rounded-[26px] border border-border bg-card px-6 pb-6 pt-7 shadow-2xl">
                        <Animated.View style={{ transform: [{ scale: iconScaleAnim }] }}>
                            <View
                                className={cn(
                                    'mb-4 h-20 w-20 items-center justify-center rounded-full',
                                    theme.bgClass
                                )}
                            >
                                <Ionicons name={theme.icon} size={46} color={theme.color} />
                            </View>
                        </Animated.View>

                        <Text className="mb-2 text-center text-xl font-bold text-foreground">{title}</Text>
                        <Text className="mb-6 px-2 text-center text-[15px] leading-[22px] text-muted-foreground">
                            {renderMessage(message)}
                        </Text>

                        {isConfirmMode ? (
                            <View className="w-full flex-row gap-3">
                                <TouchableOpacity
                                    className="flex-1 items-center justify-center rounded-2xl bg-secondary py-3.5"
                                    onPress={onClose}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-[15px] font-semibold text-muted-foreground">
                                        {cancelText}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className={cn(
                                        'flex-[1.5] items-center justify-center rounded-2xl py-3.5',
                                        theme.btnClass
                                    )}
                                    onPress={onConfirm}
                                    activeOpacity={0.75}
                                >
                                    <Text className="text-[15px] font-bold text-white">{confirmText}</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity
                                className={cn('w-full items-center justify-center rounded-2xl py-3.5', theme.btnClass)}
                                onPress={onConfirm || onClose}
                                activeOpacity={0.75}
                            >
                                <Text className="text-[15px] font-bold text-white">{confirmText}</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
};

export default GlobalAlert;
