import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    Easing,
    Modal,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { cn } from '@/lib/utils';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function SmoothModal({
    visible = false,
    onClose,
    type = 'bottom',
    dismissOnBackdrop = true,
    contentStyle,
    contentClassName,
    showHandle = type === 'bottom',
    children,
}) {
    const [showModal, setShowModal] = useState(visible);
    const isBottom = type === 'bottom';

    const backdropAnim = useRef(new Animated.Value(0)).current;
    const translateAnim = useRef(new Animated.Value(isBottom ? SCREEN_HEIGHT * 0.6 : 24)).current;
    const scaleAnim = useRef(new Animated.Value(isBottom ? 1 : 0.88)).current;

    useEffect(() => {
        const currentHeight = Dimensions.get('window').height;
        if (visible) {
            setShowModal(true);
            backdropAnim.setValue(0);

            if (isBottom) {
                translateAnim.setValue(currentHeight * 0.55);
                Animated.parallel([
                    Animated.timing(backdropAnim, {
                        toValue: 1,
                        duration: 260,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                    Animated.spring(translateAnim, {
                        toValue: 0,
                        friction: 8,
                        tension: 65,
                        useNativeDriver: true,
                    }),
                ]).start();
            } else {
                translateAnim.setValue(20);
                scaleAnim.setValue(0.88);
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
                    Animated.timing(translateAnim, {
                        toValue: 0,
                        duration: 240,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                ]).start();
            }
        } else if (showModal) {
            if (isBottom) {
                Animated.parallel([
                    Animated.timing(backdropAnim, {
                        toValue: 0,
                        duration: 200,
                        easing: Easing.in(Easing.cubic),
                        useNativeDriver: true,
                    }),
                    Animated.timing(translateAnim, {
                        toValue: currentHeight * 0.55,
                        duration: 220,
                        easing: Easing.in(Easing.cubic),
                        useNativeDriver: true,
                    }),
                ]).start(({ finished }) => {
                    if (finished) {
                        setShowModal(false);
                    }
                });
            } else {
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
                    Animated.timing(translateAnim, {
                        toValue: 14,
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
        }
    }, [visible, isBottom, backdropAnim, scaleAnim, translateAnim, showModal]);

    const handleBackdropPress = () => {
        if (dismissOnBackdrop && onClose) {
            onClose();
        }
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
            <View className={cn('flex-1', isBottom ? 'justify-end' : 'items-center justify-center p-6')}>
                <TouchableWithoutFeedback onPress={handleBackdropPress}>
                    <Animated.View
                        style={{ opacity: backdropAnim }}
                        className="absolute inset-0 bg-slate-900/65"
                    />
                </TouchableWithoutFeedback>

                <Animated.View
                    style={[
                        contentStyle,
                        {
                            transform: isBottom
                                ? [{ translateY: translateAnim }]
                                : [{ translateY: translateAnim }, { scale: scaleAnim }],
                        },
                    ]}
                    className={cn(
                        'overflow-hidden bg-card shadow-2xl',
                        isBottom
                            ? 'max-h-[92%] w-full max-w-[680px] self-center rounded-t-[28px]'
                            : 'max-h-[90%] w-full max-w-[440px] rounded-3xl',
                        contentClassName
                    )}
                >
                    {isBottom && showHandle ? (
                        <View className="mb-1 mt-2.5 h-1.5 w-11 self-center rounded-full bg-input" />
                    ) : null}
                    {children}
                </Animated.View>
            </View>
        </Modal>
    );
}
