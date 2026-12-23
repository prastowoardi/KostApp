import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    AccessibilityInfo,
    ActivityIndicator,
    Animated,
    Easing,
    Image,
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CustomSplashScreen from '../components/CustomSplashScreen';
import GlobalAlert from '../components/GlobalAlert';
import {
    registerForPushNotificationsAsync,
    requestNotificationPermissionsAsync,
    syncPushTokenWithBackend,
} from '../helpers/notificationHelper';
import { API_URL, clearAuthSession } from '../helpers/api';
import styles from '../styles/auth.styles';

// Skip the startup splash on subsequent logout/401 redirects to '/'.
let hasPlayedStartupSplash = false;

export default function LoginScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { height: screenHeight } = useWindowDimensions();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [authResult, setAuthResult] = useState(null);
    const [showSplash, setShowSplash] = useState(() => !hasPlayedStartupSplash);
    const [splashExiting, setSplashExiting] = useState(false);
    const [secureText, setSecureText] = useState(true);
    const [focusedField, setFocusedField] = useState(null);
    const [reduceMotion, setReduceMotion] = useState(false);
    const [motionChecked, setMotionChecked] = useState(false);
    const [keyboardHeight, setKeyboardHeight] = useState(0);
    const [scrollLayoutHeight, setScrollLayoutHeight] = useState(0);

    const scrollViewRef = useRef(null);
    const passwordInputRef = useRef(null);
    const entrancePlayedRef = useRef(false);
    const permissionRequestedRef = useRef(false);
    const restingHeightRef = useRef(0);
    const keyboardHeightRef = useRef(0);
    const formLayoutRef = useRef({ y: 0, height: 0 });
    const inputYRef = useRef({ email: 0, password: 0 });

    const headerAnim = useRef(new Animated.Value(0)).current;
    const cardAnim = useRef(new Animated.Value(0)).current;
    const buttonScale = useRef(new Animated.Value(1)).current;
    const shakeAnim = useRef(new Animated.Value(0)).current;

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'info',
        onConfirm: null,
        confirmText: 'OK',
    });

    useEffect(() => {
        let active = true;
        const fallbackTimer = setTimeout(() => {
            if (active) setMotionChecked(true);
        }, 250);

        AccessibilityInfo.isReduceMotionEnabled()
            .then((enabled) => {
                if (active) {
                    clearTimeout(fallbackTimer);
                    setReduceMotion(Boolean(enabled));
                    setMotionChecked(true);
                }
            })
            .catch(() => {
                if (active) {
                    clearTimeout(fallbackTimer);
                    setMotionChecked(true);
                }
            });

        const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
            if (active) setReduceMotion(Boolean(enabled));
        });
        return () => {
            active = false;
            clearTimeout(fallbackTimer);
            sub?.remove?.();
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        const checkExistingAuth = async () => {
            try {
                SplashScreen.hideAsync().catch(() => {});
                const [token, userData] = await Promise.all([
                    AsyncStorage.getItem('userToken'),
                    AsyncStorage.getItem('userData'),
                ]);

                const cleanToken = token ? token.replace(/"/g, '').trim() : '';

                if (cleanToken && userData && isMounted) {
                    const parsedUser = JSON.parse(userData);
                    const target =
                        parsedUser?.role === 'admin' || parsedUser?.role === 'staff'
                            ? '/admin/dashboard'
                            : '/tenant/dashboard';
                    setAuthResult({ isLoggedIn: true, target });
                    syncPushTokenWithBackend().catch(() => {});
                    return;
                } else if (isMounted) {
                    await clearAuthSession();
                }
            } catch {
                await clearAuthSession();
            }
            if (isMounted) setAuthResult({ isLoggedIn: false });
        };

        checkExistingAuth();
        return () => { isMounted = false; };
    }, []);

    // Route immediately on cached session when startup splash was already played.
    useEffect(() => {
        if (!authResult) return;

        if (authResult.isLoggedIn && authResult.target && !showSplash) {
            router.replace(authResult.target);
        } else if (!authResult.isLoggedIn && !showSplash && !permissionRequestedRef.current) {
            permissionRequestedRef.current = true;
            requestNotificationPermissionsAsync().catch(() => {});
        }
    }, [authResult, showSplash, router]);

    // Trigger form entrance as the splash fades out, or immediately after logout.
    const canRevealLogin = motionChecked && authResult?.isLoggedIn === false && (!showSplash || splashExiting);

    // Track keyboard height for Android edge-to-edge where the OS does not resize the window.
    useEffect(() => {
        const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
        const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

        const showSub = Keyboard.addListener(showEvent, (event) => {
            const height = event?.endCoordinates?.height || 0;
            keyboardHeightRef.current = height;
            setKeyboardHeight(height);
        });
        const hideSub = Keyboard.addListener(hideEvent, () => {
            keyboardHeightRef.current = 0;
            setKeyboardHeight(0);
        });

        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);

    const isOsResized =
        keyboardHeight > 0 &&
        restingHeightRef.current > 0 &&
        restingHeightRef.current - scrollLayoutHeight > keyboardHeight * 0.5;
    const androidKeyboardPadding =
        Platform.OS === 'android' && keyboardHeight > 0 && !isOsResized ? keyboardHeight : 0;

    useEffect(() => {
        if (!keyboardHeight || !focusedField) return;
        const { y: formY, height: cardH } = formLayoutRef.current;
        if (!cardH) return;

        const containerH = scrollLayoutHeight || screenHeight;
        const visibleH = isOsResized ? containerH : Math.max(0, containerH - keyboardHeight);
        if (!visibleH) return;

        const idealForCardBottom = Math.max(0, formY + cardH - (visibleH - 16));
        const fieldY = inputYRef.current[focusedField] || 0;
        const maxForFocused = Math.max(0, formY + fieldY - insets.top - 24);
        const targetY = Math.min(idealForCardBottom, maxForFocused);

        const rafId = requestAnimationFrame(() => {
            scrollViewRef.current?.scrollTo({ y: targetY, animated: !reduceMotion });
        });
        return () => cancelAnimationFrame(rafId);
    }, [keyboardHeight, focusedField, scrollLayoutHeight, screenHeight, isOsResized, insets.top, reduceMotion]);

    useEffect(() => {
        if (!canRevealLogin || entrancePlayedRef.current) return;
        entrancePlayedRef.current = true;

        if (reduceMotion) {
            headerAnim.setValue(1);
            cardAnim.setValue(1);
            return;
        }

        Animated.parallel([
            Animated.timing(headerAnim, {
                toValue: 1,
                duration: 380,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(cardAnim, {
                toValue: 1,
                duration: 420,
                delay: 80,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
            }),
        ]).start();
    }, [canRevealLogin, reduceMotion, headerAnim, cardAnim]);

    const handleSplashExitStart = useCallback(() => {
        setSplashExiting(true);
    }, []);

    const handleSplashFinish = useCallback(() => {
        hasPlayedStartupSplash = true;
        setShowSplash(false);
    }, []);

    const triggerShake = () => {
        if (reduceMotion) return;
        shakeAnim.setValue(0);
        Animated.sequence([
            Animated.timing(shakeAnim, { toValue: -8, duration: 55, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: -5, duration: 55, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: 5, duration: 55, useNativeDriver: true }),
            Animated.timing(shakeAnim, { toValue: 0, duration: 50, useNativeDriver: true }),
        ]).start();
    };

    const handlePressIn = () => {
        if (reduceMotion || loading) return;
        Animated.spring(buttonScale, {
            toValue: 0.975,
            speed: 50,
            bounciness: 0,
            useNativeDriver: true,
        }).start();
    };

    const handlePressOut = () => {
        if (reduceMotion) {
            buttonScale.setValue(1);
            return;
        }
        Animated.spring(buttonScale, {
            toValue: 1,
            friction: 6,
            tension: 120,
            useNativeDriver: true,
        }).start();
    };

    const showAlert = (title, message, type = 'info', onConfirm = null, confirmText = 'OK') => {
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
            onConfirm: () => {
                setAlertConfig(prev => ({ ...prev, visible: false }));
                if (onConfirm) onConfirm();
            },
            confirmText,
        });
    };

    const handleLogin = async () => {
        if (loading) return;
        const trimmedEmail = email.trim();
        const trimmedPassword = password.trim();

        if (!trimmedEmail || !trimmedPassword) {
            triggerShake();
            showAlert('Oops', 'Email dan password tidak boleh kosong.', 'warning');
            return;
        }

        setFocusedField(null);
        setLoading(true);
        try {
            let pushToken = null;
            try {
                pushToken = await registerForPushNotificationsAsync();
            } catch (tokenError) {
                console.log('Push Token Error:', tokenError?.message);
            }

            const response = await axios.post(
                `${API_URL}/login`,
                {
                    email: trimmedEmail,
                    password: trimmedPassword,
                    push_token: pushToken,
                },
                {
                    headers: { Accept: 'application/json' },
                    timeout: 12000,
                }
            );

            if (response.data && response.data.token && response.data.user) {
                const { token, user } = response.data;
                const cleanToken = token.toString().replace(/"/g, '').trim();

                await AsyncStorage.multiRemove(['cached_admin_stats', 'cached_tenant_data']);
                await AsyncStorage.setItem('userToken', cleanToken);
                await AsyncStorage.setItem('userData', JSON.stringify(user));
                if (pushToken) {
                    await AsyncStorage.setItem('last_synced_push_token', pushToken);
                }

                if (user.role === 'admin' || user.role === 'staff') {
                    router.replace('/admin/dashboard');
                } else {
                    router.replace('/tenant/dashboard');
                }
            } else {
                triggerShake();
                showAlert('Login Gagal', 'Data autentikasi tidak valid.', 'error');
            }
        } catch (error) {
            console.log('Login Error:', error.response?.data || error.message);
            triggerShake();
            const isNetworkError = !error.response;
            const msg = isNetworkError
                ? 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.'
                : (error.response?.data?.message ||
                    error.response?.data?.error ||
                    'Email atau password yang Anda masukkan salah.');
            showAlert('Gagal Masuk', msg, 'error', null, 'Coba Lagi');
        } finally {
            setLoading(false);
        }
    };

    const headerTranslateY = headerAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [-10, 0],
    });

    const cardTranslateY = cardAnim.interpolate({
        inputRange: [0, 1],
        outputRange: [18, 0],
    });

    const showLoginForm = authResult?.isLoggedIn === false;

    return (
        <View style={showLoginForm ? styles.container : styles.bootBackdrop}>
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            {showLoginForm && (
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={styles.container}
                >
                    <ScrollView
                        ref={scrollViewRef}
                        onLayout={(event) => {
                            const height = event.nativeEvent.layout.height;
                            if (keyboardHeightRef.current === 0) {
                                restingHeightRef.current = height;
                            }
                            setScrollLayoutHeight(height);
                        }}
                        contentContainerStyle={[
                            styles.scrollContent,
                            { paddingBottom: insets.bottom + 24 + androidKeyboardPadding },
                        ]}
                        bounces={false}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <LinearGradient
                            colors={['#0f172a', '#1e293b', '#1e3a8a']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 1 }}
                            style={[
                                styles.header,
                                {
                                    height: screenHeight < 700 ? 240 : screenHeight >= 800 ? Math.min(340, Math.round(screenHeight * 0.36)) : 280,
                                    minHeight: screenHeight < 700 ? 230 : screenHeight >= 800 ? 310 : 270,
                                    paddingTop: insets.top + (screenHeight >= 800 ? 25 : 15),
                                },
                            ]}
                        >
                            <Animated.View
                                style={{
                                    alignItems: 'center',
                                    opacity: headerAnim,
                                    transform: [{ translateY: headerTranslateY }],
                                }}
                            >
                                <View style={styles.logoCircle}>
                                    <Image
                                        source={require('../assets/serrata.png')}
                                        style={styles.logoImage}
                                        resizeMode="contain"
                                        accessibilityLabel="Logo Serrata Kost"
                                    />
                                </View>
                                <Text style={styles.logoText}>Serrata Kost</Text>
                                <Text style={styles.tagline}>Chill & Comfort Living</Text>
                            </Animated.View>
                        </LinearGradient>

                        <View
                            style={[styles.formContainer, { marginTop: screenHeight >= 800 ? -15 : -35 }]}
                            onLayout={(event) => {
                                formLayoutRef.current.y = event.nativeEvent.layout.y;
                            }}
                        >
                            <Animated.View
                                onLayout={(event) => {
                                    formLayoutRef.current.height = event.nativeEvent.layout.height;
                                }}
                                style={[
                                    styles.card,
                                    {
                                        opacity: cardAnim,
                                        transform: [
                                            { translateY: cardTranslateY },
                                            { translateX: shakeAnim },
                                        ],
                                    },
                                ]}
                            >
                                <Text style={styles.welcomeTitle}>Selamat Datang</Text>
                                <Text style={styles.welcomeSub}>Silakan masuk ke akun Anda</Text>

                                <Text style={styles.inputLabel}>Email</Text>
                                <View
                                    onLayout={(event) => {
                                        inputYRef.current.email = event.nativeEvent.layout.y;
                                    }}
                                    style={[
                                        styles.inputGroup,
                                        focusedField === 'email' && styles.inputGroupFocused,
                                    ]}
                                >
                                    <Ionicons
                                        name="mail-outline"
                                        size={20}
                                        color={focusedField === 'email' ? '#1e3a8a' : '#2563eb'}
                                        style={styles.inputIcon}
                                        importantForAccessibility="no"
                                        accessible={false}
                                    />
                                    <TextInput
                                        style={styles.input}
                                        placeholder="nama@email.com"
                                        accessibilityLabel="Email"
                                        value={email}
                                        onChangeText={setEmail}
                                        onFocus={() => setFocusedField('email')}
                                        onBlur={() => setFocusedField((prev) => (prev === 'email' ? null : prev))}
                                        onSubmitEditing={() => passwordInputRef.current?.focus()}
                                        returnKeyType="next"
                                        autoCapitalize="none"
                                        autoComplete="email"
                                        keyboardType="email-address"
                                        editable={!loading}
                                        placeholderTextColor="#64748b"
                                    />
                                </View>

                                <Text style={styles.inputLabel}>Password</Text>
                                <View
                                    onLayout={(event) => {
                                        inputYRef.current.password = event.nativeEvent.layout.y;
                                    }}
                                    style={[
                                        styles.inputGroup,
                                        focusedField === 'password' && styles.inputGroupFocused,
                                    ]}
                                >
                                    <Ionicons
                                        name="lock-closed-outline"
                                        size={20}
                                        color={focusedField === 'password' ? '#1e3a8a' : '#2563eb'}
                                        style={styles.inputIcon}
                                        importantForAccessibility="no"
                                        accessible={false}
                                    />
                                    <TextInput
                                        ref={passwordInputRef}
                                        style={styles.input}
                                        placeholder="Masukkan password"
                                        accessibilityLabel="Password"
                                        value={password}
                                        onChangeText={setPassword}
                                        onFocus={() => setFocusedField('password')}
                                        onBlur={() => setFocusedField((prev) => (prev === 'password' ? null : prev))}
                                        onSubmitEditing={handleLogin}
                                        returnKeyType="done"
                                        autoComplete="password"
                                        secureTextEntry={secureText}
                                        editable={!loading}
                                        placeholderTextColor="#64748b"
                                    />
                                    <TouchableOpacity
                                        onPress={() => setSecureText(!secureText)}
                                        style={[
                                            styles.eyeButton,
                                            Platform.OS === 'web' && { cursor: 'pointer' },
                                        ]}
                                        accessibilityRole="button"
                                        accessibilityLabel={secureText ? 'Tampilkan password' : 'Sembunyikan password'}
                                    >
                                        <Ionicons
                                            name={secureText ? 'eye-off-outline' : 'eye-outline'}
                                            size={20}
                                            color="#64748b"
                                            importantForAccessibility="no"
                                            accessible={false}
                                        />
                                    </TouchableOpacity>
                                </View>

                                <Animated.View style={{ transform: [{ scale: buttonScale }] }}>
                                    <Pressable
                                        style={[
                                            styles.button,
                                            loading && styles.buttonDisabled,
                                            Platform.OS === 'web' && {
                                                cursor: loading ? 'not-allowed' : 'pointer',
                                            },
                                        ]}
                                        onPress={handleLogin}
                                        onPressIn={handlePressIn}
                                        onPressOut={handlePressOut}
                                        disabled={loading}
                                        accessibilityRole="button"
                                        accessibilityLabel="Masuk ke akun Serrata Kost"
                                        accessibilityState={{ disabled: loading, busy: loading }}
                                    >
                                        <LinearGradient
                                            colors={['#0f172a', '#1e3a8a']}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.gradientBtn}
                                        >
                                            {loading ? (
                                                <ActivityIndicator color="#fff" />
                                            ) : (
                                                <View style={styles.btnContent}>
                                                    <Text style={styles.buttonText}>MASUK SEKARANG</Text>
                                                    <Ionicons
                                                        name="arrow-forward"
                                                        size={18}
                                                        color="#fff"
                                                        style={{ marginLeft: 8 }}
                                                        importantForAccessibility="no"
                                                        accessible={false}
                                                    />
                                                </View>
                                            )}
                                        </LinearGradient>
                                    </Pressable>
                                </Animated.View>
                            </Animated.View>

                            <Animated.Text style={[styles.footerText, { opacity: cardAnim }]}>
                                © 2026 Serrata Kost
                            </Animated.Text>
                        </View>
                    </ScrollView>

                    <GlobalAlert
                        visible={alertConfig.visible}
                        title={alertConfig.title}
                        message={alertConfig.message}
                        type={alertConfig.type}
                        onClose={() => setAlertConfig(prev => ({ ...prev, visible: false }))}
                        onConfirm={alertConfig.onConfirm}
                        confirmText={alertConfig.confirmText}
                    />
                </KeyboardAvoidingView>
            )}

            {/* Overlay the splash over the mounted login view for a true cross-fade. */}
            {showSplash && (
                <CustomSplashScreen
                    ready={authResult !== null}
                    skipExitFade={authResult?.isLoggedIn === true}
                    reduceMotion={reduceMotion}
                    motionReady={motionChecked}
                    onExitStart={handleSplashExitStart}
                    onFinish={handleSplashFinish}
                />
            )}
        </View>
    );
}
