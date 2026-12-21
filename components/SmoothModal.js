import { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    Modal,
    StyleSheet,
    TouchableWithoutFeedback,
    useWindowDimensions,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import KeyboardAwareView from './KeyboardAwareView';

export default function SmoothModal({
    visible = false,
    onClose,
    type = 'bottom',
    dismissOnBackdrop = true,
    contentStyle,
    showHandle = type === 'bottom',
    children,
}) {
    const { height: windowHeight } = useWindowDimensions();
    const insets = useSafeAreaInsets();
    const [showModal, setShowModal] = useState(visible);
    const showModalRef = useRef(visible);
    const wasVisibleRef = useRef(false);
    const windowHeightRef = useRef(windowHeight);
    const activeAnimRef = useRef(null);
    const isBottom = type === 'bottom';

    const backdropAnim = useRef(new Animated.Value(0)).current;
    const translateAnim = useRef(new Animated.Value(isBottom ? windowHeight * 0.6 : 24)).current;
    const scaleAnim = useRef(new Animated.Value(isBottom ? 1 : 0.88)).current;

    useEffect(() => {
        windowHeightRef.current = windowHeight;
    }, [windowHeight]);

    useEffect(() => {
        activeAnimRef.current?.stop();

        if (visible) {
            const isFreshOpen = !wasVisibleRef.current;
            wasVisibleRef.current = true;
            showModalRef.current = true;
            setShowModal(true);

            if (!isFreshOpen) {
                backdropAnim.setValue(1);
                translateAnim.setValue(0);
                scaleAnim.setValue(1);
                return;
            }

            backdropAnim.setValue(0);

            if (isBottom) {
                translateAnim.setValue(windowHeightRef.current * 0.55);
                activeAnimRef.current = Animated.parallel([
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
                ]);
            } else {
                translateAnim.setValue(20);
                scaleAnim.setValue(0.88);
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
                    Animated.timing(translateAnim, {
                        toValue: 0,
                        duration: 240,
                        easing: Easing.out(Easing.cubic),
                        useNativeDriver: true,
                    }),
                ]);
            }
            activeAnimRef.current.start();
        } else {
            wasVisibleRef.current = false;
            if (showModalRef.current) {
                if (isBottom) {
                    activeAnimRef.current = Animated.parallel([
                        Animated.timing(backdropAnim, {
                            toValue: 0,
                            duration: 200,
                            easing: Easing.in(Easing.cubic),
                            useNativeDriver: true,
                        }),
                        Animated.timing(translateAnim, {
                            toValue: windowHeightRef.current * 0.55,
                            duration: 220,
                            easing: Easing.in(Easing.cubic),
                            useNativeDriver: true,
                        }),
                    ]);
                } else {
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
                        Animated.timing(translateAnim, {
                            toValue: 14,
                            duration: 180,
                            easing: Easing.in(Easing.cubic),
                            useNativeDriver: true,
                        }),
                    ]);
                }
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
    }, [visible, isBottom, backdropAnim, scaleAnim, translateAnim]);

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
            onRequestClose={onClose || (() => {})}
            statusBarTranslucent
        >
            <KeyboardAwareView
                style={[styles.wrapper, isBottom ? styles.wrapperBottom : styles.wrapperCenter]}
            >
                <TouchableWithoutFeedback onPress={handleBackdropPress}>
                    <Animated.View style={[styles.backdrop, { opacity: backdropAnim }]} />
                </TouchableWithoutFeedback>

                <Animated.View
                    style={[
                        isBottom ? styles.sheetContainer : styles.dialogContainer,
                        isBottom && { paddingBottom: Math.max(insets.bottom, 12) },
                        contentStyle,
                        {
                            transform: isBottom
                                ? [{ translateY: translateAnim }]
                                : [{ translateY: translateAnim }, { scale: scaleAnim }],
                        },
                    ]}
                >
                    {isBottom && showHandle && <View style={styles.handlePill} />}
                    {children}
                </Animated.View>
            </KeyboardAwareView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    wrapper: {
        flex: 1,
    },
    wrapperBottom: {
        justifyContent: 'flex-end',
    },
    wrapperCenter: {
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
    },
    sheetContainer: {
        backgroundColor: '#ffffff',
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        width: '100%',
        maxWidth: 680,
        maxHeight: '92%',
        alignSelf: 'center',
        overflow: 'hidden',
        elevation: 24,
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.15,
        shadowRadius: 18,
    },
    dialogContainer: {
        backgroundColor: '#ffffff',
        borderRadius: 24,
        width: '100%',
        maxWidth: 440,
        maxHeight: '90%',
        overflow: 'hidden',
        elevation: 24,
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.2,
        shadowRadius: 20,
    },
    handlePill: {
        width: 44,
        height: 5,
        borderRadius: 3,
        backgroundColor: '#cbd5e1',
        alignSelf: 'center',
        marginTop: 10,
        marginBottom: 4,
    },
});
