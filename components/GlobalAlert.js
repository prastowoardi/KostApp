import { useEffect, useRef, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import {
    Animated,
    Easing,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';

const ALERT_CONFIG = {
    success: {
        icon: 'checkmark-circle',
        color: '#047857',
        bg: '#ecfdf5',
        btn: '#047857',
        haptic: Haptics.NotificationFeedbackType.Success,
    },
    error: {
        icon: 'close-circle',
        color: '#b91c1c',
        bg: '#fef2f2',
        btn: '#b91c1c',
        haptic: Haptics.NotificationFeedbackType.Error,
    },
    warning: {
        icon: 'warning',
        color: '#b45309',
        bg: '#fffbeb',
        btn: '#b45309',
        haptic: Haptics.NotificationFeedbackType.Warning,
    },
    info: {
        icon: 'information-circle',
        color: '#2563eb',
        bg: '#eff6ff',
        btn: '#2563eb',
        haptic: Haptics.ImpactFeedbackStyle.Light,
    },
    confirmation: {
        icon: 'help-circle-outline',
        color: '#1e3a8a',
        bg: '#eff6ff',
        btn: '#1e3a8a',
        haptic: Haptics.ImpactFeedbackStyle.Medium,
    },
};

const GlobalAlert = ({
    visible,
    title,
    message,
    type = 'success',
    onClose,
    onConfirm,
    confirmText = "OK",
    cancelText = "Batal",
    isConfirmation = false,
}) => {
    const isConfirmMode = isConfirmation || type === 'confirmation';
    const theme = ALERT_CONFIG[type] || ALERT_CONFIG.success;

    const [showModal, setShowModal] = useState(visible);
    const showModalRef = useRef(visible);
    const wasVisibleRef = useRef(false);
    const activeAnimRef = useRef(null);
    const typeRef = useRef(type);
    const hapticRef = useRef(theme.haptic);

    useEffect(() => {
        typeRef.current = type;
        hapticRef.current = theme.haptic;
    }, [type, theme.haptic]);

    const backdropAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.86)).current;
    const translateYAnim = useRef(new Animated.Value(20)).current;
    const iconScaleAnim = useRef(new Animated.Value(0.6)).current;

    useEffect(() => {
        activeAnimRef.current?.stop();

        if (visible) {
            const isFreshOpen = !wasVisibleRef.current;
            wasVisibleRef.current = true;
            showModalRef.current = true;
            setShowModal(true);

            // Only restart entrance and fire haptics on false -> true transition.
            if (!isFreshOpen) {
                backdropAnim.setValue(1);
                scaleAnim.setValue(1);
                translateYAnim.setValue(0);
                iconScaleAnim.setValue(1);
                return;
            }

            backdropAnim.setValue(0);
            scaleAnim.setValue(0.86);
            translateYAnim.setValue(20);
            iconScaleAnim.setValue(0.6);

            try {
                const haptic = hapticRef.current;
                if (haptic) {
                    if (typeRef.current === 'confirmation' || typeRef.current === 'info') {
                        Haptics.impactAsync(haptic).catch(() => {});
                    } else {
                        Haptics.notificationAsync(haptic).catch(() => {});
                    }
                }
            } catch {
                // Ignore unsupported haptic hardware.
            }

            activeAnimRef.current = Animated.parallel([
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
            ]);
            activeAnimRef.current.start();
        } else {
            wasVisibleRef.current = false;
            if (showModalRef.current) {
                activeAnimRef.current = Animated.parallel([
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
                ]);
                activeAnimRef.current.start(({ finished }) => {
                    if (finished) {
                        showModalRef.current = false;
                        setShowModal(false);
                    }
                });
            }
        }

        return () => {
            activeAnimRef.current?.stop();
        };
    }, [visible, backdropAnim, iconScaleAnim, scaleAnim, translateYAnim]);

    const renderMessage = (text) => {
        if (!text) return null;
        const parts = text.split(/(\*.*?\*)/g);
        return parts.map((part, index) => {
            if (part.startsWith('*') && part.endsWith('*')) {
                return (
                    <Text key={index} style={{ fontWeight: 'bold', color: '#1e293b' }}>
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
            onRequestClose={onClose || (() => {})}
            statusBarTranslucent
        >
            <View style={styles.overlay}>
                <TouchableWithoutFeedback onPress={!isConfirmMode ? onClose : null}>
                    <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]} />
                </TouchableWithoutFeedback>

                <Animated.View
                    style={[
                        styles.alertBox,
                        {
                            transform: [
                                { translateY: translateYAnim },
                                { scale: scaleAnim },
                            ],
                        },
                    ]}
                >
                    <Animated.View
                        style={[
                            styles.iconContainer,
                            {
                                backgroundColor: theme.bg,
                                transform: [{ scale: iconScaleAnim }],
                            },
                        ]}
                    >
                        <Ionicons name={theme.icon} size={46} color={theme.color} />
                    </Animated.View>

                    <ScrollView
                        style={styles.bodyScroll}
                        contentContainerStyle={styles.bodyContent}
                        bounces={false}
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={styles.title}>{title}</Text>
                        <Text style={styles.message}>{renderMessage(message)}</Text>
                    </ScrollView>

                    {isConfirmMode ? (
                        <View style={styles.buttonGroup}>
                            <TouchableOpacity
                                style={[styles.button, styles.cancelBtn]}
                                onPress={onClose}
                                activeOpacity={0.7}
                            >
                                <Text style={styles.cancelText}>{cancelText}</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.button, { backgroundColor: theme.btn, flex: 1.5 }]}
                                onPress={onConfirm}
                                activeOpacity={0.75}
                            >
                                <Text style={styles.buttonText}>{confirmText}</Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <TouchableOpacity
                            style={[styles.button, { backgroundColor: theme.btn }]}
                            onPress={onConfirm || onClose}
                            activeOpacity={0.75}
                        >
                            <Text style={styles.buttonText}>{confirmText}</Text>
                        </TouchableOpacity>
                    )}
                </Animated.View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 28,
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
    },
    alertBox: {
        width: '100%',
        maxWidth: 420,
        maxHeight: '90%',
        backgroundColor: '#ffffff',
        borderRadius: 26,
        paddingHorizontal: 26,
        paddingTop: 28,
        paddingBottom: 24,
        alignItems: 'center',
        elevation: 24,
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.25,
        shadowRadius: 24,
    },
    iconContainer: {
        width: 82,
        height: 82,
        borderRadius: 41,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 18,
    },
    bodyScroll: {
        width: '100%',
        flexGrow: 0,
        flexShrink: 1,
        marginBottom: 24,
    },
    bodyContent: {
        alignItems: 'center',
    },
    title: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#0f172a',
        marginBottom: 8,
        textAlign: 'center',
    },
    message: {
        fontSize: 15,
        color: '#64748b',
        textAlign: 'center',
        lineHeight: 22,
        paddingHorizontal: 8,
    },
    button: {
        width: '100%',
        paddingVertical: 14,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonText: {
        color: 'white',
        fontWeight: '700',
        fontSize: 15,
    },
    buttonGroup: {
        flexDirection: 'row',
        width: '100%',
        gap: 12,
    },
    cancelBtn: {
        flex: 1,
        backgroundColor: '#f1f5f9',
    },
    cancelText: {
        color: '#475569',
        fontWeight: '600',
        fontSize: 15,
    },
});

export default GlobalAlert;
