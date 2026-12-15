import '../lib/nativewindInterop';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Platform,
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
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Label } from '../components/ui/label';
import { API_URL, clearAuthSession } from '../helpers/api';
import {
    registerForPushNotificationsAsync,
    requestNotificationPermissionsAsync,
    syncPushTokenWithBackend,
} from '../helpers/notificationHelper';
import { uiColors } from '../lib/theme';

export default function LoginScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { height: screenHeight } = useWindowDimensions();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [checkingAuth, setCheckingAuth] = useState(true);
    const [authResult, setAuthResult] = useState(null);
    const [splashFinished, setSplashFinished] = useState(false);
    const [secureText, setSecureText] = useState(true);

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'info',
        onConfirm: null,
        confirmText: 'OK',
    });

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
                } else if (!cleanToken && isMounted) {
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

    useEffect(() => {
        if (splashFinished && authResult) {
            if (authResult.isLoggedIn && authResult.target) {
                router.replace(authResult.target);
            } else {
                setCheckingAuth(false);
                requestNotificationPermissionsAsync().catch(() => {});
            }
        }
    }, [splashFinished, authResult, router]);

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
        const trimmedEmail = email.trim();
        const trimmedPassword = password.trim();

        if (!trimmedEmail || !trimmedPassword) {
            showAlert('Oops', 'Email dan password tidak boleh kosong.', 'warning');
            return;
        }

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

            if (response.data && response.data.token) {
                const { token, user } = response.data;
                const cleanToken = token.toString().replace(/"/g, '').trim();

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
                showAlert('Login Gagal', 'Data autentikasi tidak valid.', 'error');
            }
        } catch (error) {
            console.log('Login Error:', error.response?.data || error.message);
            const msg =
                error.response?.data?.message ||
                error.response?.data?.error ||
                'Email atau password yang Anda masukkan salah.';
            showAlert('Gagal Masuk', msg, 'error', null, 'Coba Lagi');
        } finally {
            setLoading(false);
        }
    };

    if (checkingAuth) {
        return <CustomSplashScreen onFinish={() => setSplashFinished(true)} />;
    }

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            className="flex-1 bg-background"
        >
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />
            <ScrollView
                contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }}
                bounces={false}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <LinearGradient
                    colors={['#0f172a', '#1e293b', '#1e3a8a']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{ paddingTop: insets.top + (screenHeight >= 800 ? 28 : 16) }}
                    className="items-center justify-center rounded-b-[44px] px-8 pb-20"
                >
                    <View className="mb-4 h-20 w-20 items-center justify-center overflow-hidden rounded-full border-2 border-white/30 bg-white p-2.5 shadow-lg">
                        <Image
                            source={require('../assets/serrata.png')}
                            className="h-full w-full"
                            resizeMode="contain"
                        />
                    </View>
                    <Text className="text-3xl font-bold tracking-tight text-white">Serrata Kost</Text>
                    <Text className="mt-1 text-sm font-medium text-blue-200">Chill & Comfort Living</Text>
                </LinearGradient>

                <View className="-mt-11 flex-1 px-6">
                    <Card className="mx-auto w-full max-w-[460px] rounded-3xl shadow-xl shadow-slate-900/10">
                        <CardContent className="p-6 pt-6">
                            <Text className="text-center text-2xl font-bold text-foreground">Selamat Datang 👋</Text>
                            <Text className="mb-6 mt-1 text-center text-sm text-muted-foreground">
                                Silakan masuk ke akun Anda
                            </Text>

                            <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                Email
                            </Label>
                            <View className="mb-4 flex-row items-center rounded-xl border border-input bg-background px-3.5">
                                <Ionicons name="mail-outline" size={20} color={uiColors.primary} />
                                <TextInput
                                    className="ml-2.5 h-12 flex-1 text-base text-foreground"
                                    placeholder="nama@email.com"
                                    placeholderTextColor={uiColors.subtleForeground}
                                    value={email}
                                    onChangeText={setEmail}
                                    autoCapitalize="none"
                                    keyboardType="email-address"
                                    editable={!loading}
                                />
                            </View>

                            <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                Password
                            </Label>
                            <View className="mb-6 flex-row items-center rounded-xl border border-input bg-background px-3.5">
                                <Ionicons name="lock-closed-outline" size={20} color={uiColors.primary} />
                                <TextInput
                                    className="ml-2.5 h-12 flex-1 text-base text-foreground"
                                    placeholder="Masukkan password"
                                    placeholderTextColor={uiColors.subtleForeground}
                                    value={password}
                                    onChangeText={setPassword}
                                    secureTextEntry={secureText}
                                    editable={!loading}
                                />
                                <TouchableOpacity
                                    onPress={() => setSecureText(!secureText)}
                                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                >
                                    <Ionicons
                                        name={secureText ? 'eye-off-outline' : 'eye-outline'}
                                        size={20}
                                        color={uiColors.subtleForeground}
                                    />
                                </TouchableOpacity>
                            </View>

                            <Button
                                className="h-14 overflow-hidden rounded-2xl p-0"
                                onPress={handleLogin}
                                disabled={loading}
                            >
                                <LinearGradient
                                    colors={['#0f172a', '#1e3a8a']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    className="h-full w-full flex-row items-center justify-center"
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#ffffff" />
                                    ) : (
                                        <>
                                            <Text className="text-base font-bold tracking-wider text-white">
                                                MASUK SEKARANG
                                            </Text>
                                            <Ionicons name="arrow-forward" size={18} color="#ffffff" style={{ marginLeft: 8 }} />
                                        </>
                                    )}
                                </LinearGradient>
                            </Button>
                        </CardContent>
                    </Card>

                    <Text className="mt-8 text-center text-xs text-muted-foreground">
                        © 2026 Serrata Kost Management System
                    </Text>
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
    );
}
