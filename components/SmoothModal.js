import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Dimensions,
    Easing,
    Modal,
    StyleSheet,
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
                        style={[
                            StyleSheet.absoluteFillObject,
                            { backgroundColor: 'rgba(15, 23, 42, 0.65)', opacity: backdropAnim },
                        ]}
                    />
                </TouchableWithoutFeedback>

                <Animated.View
                    style={[
                        {
                            width: '100%',
                            maxWidth: isBottom ? 680 : 440,
                            maxHeight: isBottom ? '92%' : '90%',
                            alignSelf: 'center',
                            backgroundColor: '#ffffff',
                            borderTopLeftRadius: isBottom ? 28 : 24,
                            borderTopRightRadius: isBottom ? 28 : 24,
                            borderBottomLeftRadius: isBottom ? 0 : 24,
                            borderBottomRightRadius: isBottom ? 0 : 24,
                            overflow: 'hidden',
                            elevation: 24,
                            shadowColor: '#0f172a',
                            shadowOffset: { width: 0, height: isBottom ? -4 : 8 },
                            shadowOpacity: 0.2,
                            shadowRadius: 20,
                        },
                        contentStyle,
                        {
                            transform: isBottom
                                ? [{ translateY: translateAnim }]
                                : [{ translateY: translateAnim }, { scale: scaleAnim }],
                        },
                    ]}
                >
                    <View className={cn('w-full', contentClassName)}>
                        {isBottom && showHandle ? (
                            <View className="mb-1 mt-2.5 h-1.5 w-11 self-center rounded-full bg-input" />
                        ) : null}
                        {children}
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
}
