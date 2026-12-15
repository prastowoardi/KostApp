import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    BackHandler,
    Image,
    Linking,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StatusBar,
    Text,
    ToastAndroid,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import LoadingScreen from '../../components/LoadingScreen';
import SmoothModal from '../../components/SmoothModal';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Progress } from '../../components/ui/progress';
import api, { clearAuthSession, getCleanToken } from '../../helpers/api';
import {
    formatMonthYear,
    formatRupiah,
    getFallbackStorageUrl,
    getInitials,
    getStorageUrl,
} from '../../helpers/formatters';
import { syncPushTokenWithBackend } from '../../helpers/notificationHelper';
import { getAppVersionLabel, triggerOtaUpdateCheck } from '../../helpers/otaHelper';
import { useAppStateResume } from '../../helpers/useAppStateResume';
import { uiColors } from '../../lib/theme';

export default function AdminDashboard() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [stats, setStats] = useState(null);
    const [adminName, setAdminName] = useState('Admin Kost');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [sendingReminderId, setSendingReminderId] = useState(null);
    const [selectedPayment, setSelectedPayment] = useState(null);
    const [zoomImage, setZoomImage] = useState(null);
    const [detailImgFailed, setDetailImgFailed] = useState(false);
    const statsRef = useRef(null);

    useEffect(() => {
        statsRef.current = stats;
    }, [stats]);

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'info',
        confirmText: 'OK',
        cancelText: 'Batal',
        onConfirm: () => {},
    });

    const fetchAdminData = useCallback(async ({ silent = false } = {}) => {
        try {
            if (!silent && !statsRef.current) {
                setLoading(true);
            }

            const cleanToken = await getCleanToken();
            if (!cleanToken) {
                await clearAuthSession();
                router.replace('/');
                return;
            }

            const response = await api.get('/admin/stats');
            if (response.data) {
                setStats(response.data);
                statsRef.current = response.data;
                AsyncStorage.setItem('cached_admin_stats', JSON.stringify(response.data)).catch(() => {});
            }
        } catch (error) {
            console.log('Error Fetch Admin Stats:', error.response?.status, error.message);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }

            if (!statsRef.current) {
                setStats({
                    total_rooms: 0,
                    occupied_rooms: 0,
                    vacant_rooms: 0,
                    vacant_rooms_list: [],
                    pending_payments: 0,
                    pending_complaints: 0,
                    monthly_income: 0,
                    monthly_expense: 0,
                    net_profit: 0,
                    total_arrears: 0,
                    unpaid_tenants_count: 0,
                    due_tenants: [],
                    active_complaints_list: [],
                    payment_history: [],
                });
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [router]);

    useEffect(() => {
        let isMounted = true;

        AsyncStorage.getItem('userData').then((userStr) => {
            if (userStr && isMounted) {
                try {
                    const u = JSON.parse(userStr);
                    if (u?.name) setAdminName(u.name);
                } catch {}
            }
        });

        AsyncStorage.getItem('cached_admin_stats').then((cachedStr) => {
            if (cachedStr && isMounted) {
                try {
                    const parsed = JSON.parse(cachedStr);
                    if (parsed && typeof parsed === 'object') {
                        setStats(parsed);
                        statsRef.current = parsed;
                        setLoading(false);
                    }
                } catch {}
            }
            fetchAdminData({ silent: Boolean(cachedStr) });
        }).catch(() => {
            fetchAdminData({ silent: false });
        });

        syncPushTokenWithBackend().catch(() => {});

        return () => {
            isMounted = false;
        };
    }, [fetchAdminData]);

    useAppStateResume(() => {
        fetchAdminData({ silent: true });
    });

    useFocusEffect(
        useCallback(() => {
            fetchAdminData({ silent: true });
        }, [fetchAdminData])
    );

    useFocusEffect(
        useCallback(() => {
            let backPressCount = 0;
            let backTimer = null;

            const onBackPress = () => {
                if (Platform.OS !== 'android') return false;

                if (alertConfig.visible) {
                    setAlertConfig((p) => ({ ...p, visible: false }));
                    return true;
                }

                if (backPressCount === 0) {
                    backPressCount += 1;
                    ToastAndroid.show('Tekan sekali lagi untuk keluar', ToastAndroid.SHORT);
                    backTimer = setTimeout(() => {
                        backPressCount = 0;
                    }, 2000);
                    return true;
                } else {
                    if (backTimer) clearTimeout(backTimer);
                    BackHandler.exitApp();
                    return true;
                }
            };

            const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);

            return () => {
                if (backTimer) clearTimeout(backTimer);
                subscription.remove();
            };
        }, [alertConfig.visible])
    );

    const handleLogout = () => {
        setAlertConfig({
            visible: true,
            title: 'Konfirmasi Keluar',
            message: 'Apakah Anda yakin ingin keluar dari akun administrator?',
            type: 'confirmation',
            confirmText: 'Keluar',
            cancelText: 'Batal',
            onConfirm: async () => {
                await clearAuthSession();
                setAlertConfig((p) => ({ ...p, visible: false }));
                router.replace('/');
            },
        });
    };

    const buildManualWaUrl = (tenant) => {
        const cleanPhone = tenant.phone ? tenant.phone.toString().replace(/\D/g, '') : '';
        const waPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;
        const days = tenant.days_left;
        const dueText =
            days < 0
                ? `telah *MELEWATI JATUH TEMPO* selama *${Math.abs(days)} hari* (Tanggal tempo: ${tenant.due_date})`
                : days === 0
                ? `jatuh tempo *HARI INI* (${tenant.due_date})`
                : `akan jatuh tempo dalam *${days} hari lagi* (${tenant.due_date})`;

        const message =
            `Halo Kak *${tenant.name}*! 👋\n\n` +
            `Kami dari pengelola Serrata Kost menginformasikan bahwa tagihan sewa kos untuk *Kamar ${tenant.room}* ${dueText}.\n\n` +
            `• *Total Tagihan:* *${formatRupiah(tenant.price)}*\n\n` +
            `Mohon untuk segera melakukan pembayaran atau konfirmasi jika sudah melakukan transfer ya Kak.\n\n` +
            `Terima kasih banyak atas kerjasamanya! 🙏✨`;

        return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
    };

    const executeSendReminder = async (tenant) => {
        setAlertConfig((p) => ({ ...p, visible: false }));
        setSendingReminderId(tenant.id);

        try {
            const res = await api.post('/admin/send-reminder', {
                tenant_id: tenant.id,
                due_date: tenant.due_date,
                days_left: tenant.days_left,
            });

            if (res.data?.status === 'success') {
                setAlertConfig({
                    visible: true,
                    title: 'Berhasil Terkirim! 🎉',
                    message: res.data.message || `Pesan penagihan otomatis berhasil dikirim ke WhatsApp *${tenant.name}*.`,
                    type: 'success',
                    confirmText: 'OK',
                    onConfirm: () => setAlertConfig((p) => ({ ...p, visible: false })),
                });
            } else {
                throw new Error(res.data?.message || 'Gagal mengirim pengingat tagihan.');
            }
        } catch (error) {
            console.log('Send reminder error:', error);
            const errMsg = error.response?.data?.message || error.message || 'Gagal terhubung ke WhatsApp Gateway.';
            const waUrl = error.response?.data?.wa_url || buildManualWaUrl(tenant);

            setAlertConfig({
                visible: true,
                title: 'Gateway Tidak Terhubung',
                message: `${errMsg}\n\nIngin membuka aplikasi WhatsApp secara manual di HP Anda?`,
                type: 'warning',
                confirmText: 'Buka WA Manual',
                cancelText: 'Batal',
                onConfirm: () => {
                    setAlertConfig((p) => ({ ...p, visible: false }));
                    Linking.openURL(waUrl).catch(() => {
                        setAlertConfig({
                            visible: true,
                            title: 'Error',
                            message: 'Gagal membuka aplikasi WhatsApp.',
                            type: 'error',
                            confirmText: 'OK',
                            onConfirm: () => setAlertConfig((p) => ({ ...p, visible: false })),
                        });
                    });
                },
            });
        } finally {
            setSendingReminderId(null);
        }
    };

    const handleSendReminder = (tenant) => {
        if (!tenant.phone) {
            return setAlertConfig({
                visible: true,
                title: 'Nomor Tidak Ada',
                message: `Nomor telepon penghuni *${tenant.name}* belum terdaftar di sistem.`,
                type: 'error',
                confirmText: 'OK',
                onConfirm: () => setAlertConfig((p) => ({ ...p, visible: false })),
            });
        }

        const days = tenant.days_left;
        const dueDesc =
            days < 0
                ? `telah telat *${Math.abs(days)} hari*`
                : days === 0
                ? `jatuh tempo *HARI INI*`
                : `akan jatuh tempo dalam *${days} hari lagi*`;

        setAlertConfig({
            visible: true,
            title: 'Kirim Tagihan Otomatis?',
            message: `Kirim pesan WhatsApp pengingat tagihan otomatis ke *${tenant.name}* (Kamar ${tenant.room})?\n\nStatus: ${dueDesc}\nTotal: *${formatRupiah(tenant.price)}*`,
            type: 'confirmation',
            confirmText: 'Ya',
            cancelText: 'Batal',
            onConfirm: () => executeSendReminder(tenant),
        });
    };

    if (loading) {
        return (
            <LoadingScreen
                title="Dashboard"
                message="Memuat data..."
                icon="home-outline"
            />
        );
    }

    const totalRooms = stats?.total_rooms || 0;
    const occupiedRooms = stats?.occupied_rooms || 0;
    const vacantRooms = stats?.vacant_rooms || 0;
    const occupancyRate = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;
    const pendingPayments = stats?.pending_payments || 0;
    const pendingComplaints = stats?.pending_complaints || 0;
    const hasPendingAction = pendingPayments > 0 || pendingComplaints > 0;
    const dueTenants = stats?.due_tenants || [];
    const activeComplaints = stats?.active_complaints_list || [];
    const vacantRoomsList = stats?.vacant_rooms_list || [];

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            fetchAdminData();
                        }}
                        colors={[uiColors.primary]}
                        tintColor="#ffffff"
                    />
                }
            >
                <LinearGradient
                    colors={['#0f172a', '#1e293b', '#1e3a8a']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{ paddingTop: insets.top + 16 }}
                    className="rounded-b-[32px] px-5 pb-14"
                >
                    <View className="flex-row items-center justify-between">
                        <View className="flex-1 pr-3">
                            <View className="mb-1.5 flex-row items-center gap-1.5 self-start rounded-full border border-white/15 bg-white/10 px-2.5 py-1">
                                <View className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                <Text className="text-[11px] font-semibold text-blue-100">Serrata Kost • Pengelola</Text>
                            </View>
                            <Text className="text-xs text-slate-300">Selamat Datang,</Text>
                            <Text className="text-2xl font-bold text-white" numberOfLines={1}>
                                {stats?.admin_name || adminName || 'Admin Kost'} 👋
                            </Text>
                        </View>

                        <View className="flex-row gap-2">
                            <TouchableOpacity
                                onPress={triggerOtaUpdateCheck}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                activeOpacity={0.7}
                                className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
                            >
                                <Ionicons name="cloud-download-outline" size={20} color="#f8fafc" />
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={handleLogout}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                activeOpacity={0.7}
                                className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
                            >
                                <Ionicons name="log-out-outline" size={20} color="#f8fafc" />
                            </TouchableOpacity>
                        </View>
                    </View>
                </LinearGradient>

                <View className="-mt-9 mx-auto w-full max-w-[760px] px-5">
                    <Card className="mb-4 shadow-lg shadow-slate-900/10">
                        <CardContent className="p-4 pt-4">
                            <View className="mb-3 flex-row items-center justify-between">
                                <View className="flex-row items-center gap-2">
                                    <View className="h-7 w-7 items-center justify-center rounded-lg bg-emerald-50">
                                        <Ionicons name="wallet-outline" size={16} color={uiColors.successDark} />
                                    </View>
                                    <Text className="text-sm font-bold text-foreground">Kinerja Keuangan</Text>
                                </View>
                                <TouchableOpacity onPress={() => router.push('/admin/finances')} activeOpacity={0.7}>
                                    <Text className="text-xs font-bold text-primary">Buku Kas ›</Text>
                                </TouchableOpacity>
                            </View>

                            <View className="mb-3.5">
                                <Text className="text-xs text-muted-foreground">Laba Bersih Bulan Ini</Text>
                                <Text
                                    className={`mt-0.5 text-2xl font-extrabold ${
                                        (stats?.net_profit || 0) >= 0 ? 'text-emerald-600' : 'text-red-600'
                                    }`}
                                >
                                    {formatRupiah(stats?.net_profit || 0)}
                                </Text>
                            </View>

                            <View className="flex-row gap-2.5">
                                <View className="flex-1 flex-row items-center rounded-xl bg-emerald-50/70 p-2.5">
                                    <Ionicons name="arrow-down-circle" size={18} color={uiColors.success} />
                                    <View className="ml-2 flex-1">
                                        <Text className="text-[10px] font-medium text-muted-foreground">Pemasukan</Text>
                                        <Text className="text-xs font-bold text-emerald-700" numberOfLines={1}>
                                            {formatRupiah(stats?.monthly_income || 0)}
                                        </Text>
                                    </View>
                                </View>

                                <View className="flex-1 flex-row items-center rounded-xl bg-red-50/70 p-2.5">
                                    <Ionicons name="arrow-up-circle" size={18} color={uiColors.destructive} />
                                    <View className="ml-2 flex-1">
                                        <Text className="text-[10px] font-medium text-muted-foreground">Pengeluaran</Text>
                                        <Text className="text-xs font-bold text-red-700" numberOfLines={1}>
                                            {formatRupiah(stats?.monthly_expense || 0)}
                                        </Text>
                                    </View>
                                </View>
                            </View>

                            {stats?.total_arrears > 0 ? (
                                <View className="mt-3 flex-row items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                                    <Ionicons name="warning-outline" size={16} color={uiColors.warningDark} />
                                    <Text className="flex-1 text-xs text-amber-800">
                                        Piutang Sewa:{' '}
                                        <Text className="font-bold">{formatRupiah(stats.total_arrears)}</Text>{' '}
                                        ({stats.unpaid_tenants_count} penghuni belum lunas)
                                    </Text>
                                </View>
                            ) : null}
                        </CardContent>
                    </Card>

                    <Card className="mb-4">
                        <CardContent className="p-4 pt-4">
                            <View className="mb-3 flex-row items-center justify-between">
                                <View className="flex-row items-center gap-2">
                                    <View className="h-7 w-7 items-center justify-center rounded-lg bg-indigo-50">
                                        <Ionicons name="bed-outline" size={16} color="#4f46e5" />
                                    </View>
                                    <Text className="text-sm font-bold text-foreground">Status Okupansi Kamar</Text>
                                </View>
                                <Badge variant="softPrimary" className="px-2.5 py-0.5">
                                    <Text className="text-[11px]">{occupancyRate}% Terisi</Text>
                                </Badge>
                            </View>

                            <Progress value={occupancyRate} className="mb-3.5 h-2" indicatorClassName="bg-primary" />

                            <View className="flex-row items-center">
                                <TouchableOpacity
                                    className="flex-1 items-center"
                                    onPress={() => router.push('/admin/room')}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-xl font-extrabold text-foreground">{totalRooms}</Text>
                                    <Text className="text-[11px] font-medium text-muted-foreground">Total Kamar</Text>
                                </TouchableOpacity>
                                <View className="h-8 w-px bg-border" />
                                <TouchableOpacity
                                    className="flex-1 items-center"
                                    onPress={() => router.push('/admin/tenant')}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-xl font-extrabold text-success">{occupiedRooms}</Text>
                                    <Text className="text-[11px] font-medium text-muted-foreground">Kamar Terisi</Text>
                                </TouchableOpacity>
                                <View className="h-8 w-px bg-border" />
                                <TouchableOpacity
                                    className="flex-1 items-center"
                                    onPress={() => router.push('/admin/room')}
                                    activeOpacity={0.7}
                                >
                                    <Text className="text-xl font-extrabold text-warning">{vacantRooms}</Text>
                                    <Text className="text-[11px] font-medium text-muted-foreground">Kamar Kosong</Text>
                                </TouchableOpacity>
                            </View>
                        </CardContent>
                    </Card>

                    {hasPendingAction ? (
                        <Card className="mb-5 border-red-200 bg-red-50/70" asChild>
                            <TouchableOpacity
                                onPress={() => {
                                    if (pendingPayments > 0) {
                                        router.push('/admin/verify');
                                    } else {
                                        router.push('/admin/complaint');
                                    }
                                }}
                                activeOpacity={0.8}
                            >
                                <CardContent className="flex-row items-center p-3.5 pt-3.5">
                                    <View className="h-9 w-9 items-center justify-center rounded-xl bg-red-100">
                                        <Ionicons name="notifications" size={18} color={uiColors.destructive} />
                                    </View>
                                    <View className="mx-3 flex-1">
                                        <Text className="text-xs font-bold text-red-800">Perlu Tindakan Anda</Text>
                                        <Text className="mt-0.5 text-[11px] text-red-700">
                                            {pendingPayments > 0 ? `${pendingPayments} pembayaran menunggu verifikasi` : ''}
                                            {pendingPayments > 0 && pendingComplaints > 0 ? ' • ' : ''}
                                            {pendingComplaints > 0 ? `${pendingComplaints} komplain aktif` : ''}
                                        </Text>
                                    </View>
                                    <Ionicons name="chevron-forward" size={18} color={uiColors.subtleForeground} />
                                </CardContent>
                            </TouchableOpacity>
                        </Card>
                    ) : null}

                    <Text className="mb-3 text-base font-bold text-foreground">Menu Manajemen</Text>
                    <View className="mb-5 flex-row flex-wrap justify-between gap-y-3">
                        <ControlBtn
                            title="Catat Bayar"
                            subtitle="Input manual"
                            icon="cash-outline"
                            color={uiColors.success}
                            bgClass="bg-emerald-50"
                            onPress={() => router.push('/admin/payment/create')}
                        />
                        <ControlBtn
                            title="Verifikasi"
                            subtitle="Bukti transfer"
                            icon="shield-checkmark-outline"
                            color={uiColors.destructive}
                            bgClass="bg-red-50"
                            badgeCount={pendingPayments}
                            onPress={() => router.push('/admin/verify')}
                        />
                        <ControlBtn
                            title="Komplain"
                            subtitle="Laporan keluhan"
                            icon="chatbubbles-outline"
                            color={uiColors.warning}
                            bgClass="bg-amber-50"
                            badgeCount={pendingComplaints}
                            onPress={() => router.push('/admin/complaint')}
                        />
                        <ControlBtn
                            title="Penghuni"
                            subtitle="Daftar sewa"
                            icon="people-outline"
                            color="#0284c7"
                            bgClass="bg-sky-50"
                            onPress={() => router.push('/admin/tenant')}
                        />
                        <ControlBtn
                            title="Kamar"
                            subtitle="Data kamar"
                            icon="bed-outline"
                            color="#6366f1"
                            bgClass="bg-indigo-50"
                            onPress={() => router.push('/admin/room')}
                        />
                        <ControlBtn
                            title="Keuangan"
                            subtitle="Buku kas kost"
                            icon="pie-chart-outline"
                            color="#8b5cf6"
                            bgClass="bg-violet-50"
                            onPress={() => router.push('/admin/finances')}
                        />
                    </View>

                    <View className="mb-3 flex-row items-center justify-between">
                        <Text className="text-base font-bold text-foreground">Pengingat Jatuh Tempo</Text>
                        {dueTenants.length > 0 ? (
                            <Badge variant="softDestructive" className="px-2.5 py-0.5">
                                <Text className="text-[11px]">{dueTenants.length} Tagihan</Text>
                            </Badge>
                        ) : null}
                    </View>

                    {dueTenants.length > 0 ? (
                        <View className="mb-5 gap-2.5">
                            {dueTenants.map((t, idx) => {
                                const isOverdue = t.days_left < 0;
                                const isToday = t.days_left === 0;
                                const badgeVariant = isOverdue
                                    ? 'softDestructive'
                                    : isToday
                                    ? 'softWarning'
                                    : 'softPrimary';

                                return (
                                    <Card key={t.uuid || idx}>
                                        <CardContent className="flex-row items-center p-3.5 pt-3.5">
                                            <View className="flex-1 pr-2.5">
                                                <View className="mb-1 flex-row items-center gap-2">
                                                    <Text className="flex-1 text-sm font-bold text-foreground" numberOfLines={1}>
                                                        {t.name}
                                                    </Text>
                                                    <Badge variant={badgeVariant} className="px-2 py-0.5">
                                                        <Text className="text-[10px]">{t.status_label}</Text>
                                                    </Badge>
                                                </View>
                                                <View className="flex-row flex-wrap items-center gap-1.5">
                                                    <Ionicons name="bed-outline" size={13} color={uiColors.mutedForeground} />
                                                    <Text className="text-[11px] text-muted-foreground">Kamar {t.room}</Text>
                                                    <Text className="text-[11px] text-muted-foreground">•</Text>
                                                    <Text className="text-[11px] font-bold text-foreground">{formatRupiah(t.price)}</Text>
                                                    <Text className="text-[11px] text-muted-foreground">• Tempo: {t.due_date}</Text>
                                                </View>
                                            </View>

                                            <TouchableOpacity
                                                className={`flex-row items-center gap-1 rounded-xl bg-[#16a34a] px-3 py-2 ${
                                                    sendingReminderId === t.id ? 'opacity-70' : ''
                                                }`}
                                                onPress={() => handleSendReminder(t)}
                                                activeOpacity={0.8}
                                                disabled={sendingReminderId === t.id}
                                            >
                                                {sendingReminderId === t.id ? (
                                                    <ActivityIndicator size="small" color="#ffffff" />
                                                ) : (
                                                    <>
                                                        <Ionicons name="logo-whatsapp" size={15} color="#ffffff" />
                                                        <Text className="text-xs font-bold text-white">Tagih</Text>
                                                    </>
                                                )}
                                            </TouchableOpacity>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </View>
                    ) : (
                        <Card className="mb-5">
                            <CardContent className="flex-row items-center gap-3 p-4 pt-4">
                                <Ionicons name="checkmark-done-circle" size={26} color={uiColors.success} />
                                <Text className="flex-1 text-xs font-medium text-muted-foreground">
                                    Semua penghuni telah lunas untuk periode ini!
                                </Text>
                            </CardContent>
                        </Card>
                    )}

                    <View className="mb-3 flex-row items-center justify-between">
                        <Text className="text-base font-bold text-foreground">Keluhan & Perbaikan Aktif</Text>
                        <TouchableOpacity onPress={() => router.push('/admin/complaint')} activeOpacity={0.7}>
                            <Text className="text-xs font-bold text-primary">Lihat Semua ›</Text>
                        </TouchableOpacity>
                    </View>

                    {activeComplaints.length > 0 ? (
                        <View className="mb-5 gap-2.5">
                            {activeComplaints.map((c, idx) => (
                                <Card key={c.uuid || idx} asChild>
                                    <TouchableOpacity
                                        onPress={() => router.push(`/admin/complaint/${c.uuid || c.id}`)}
                                        activeOpacity={0.75}
                                    >
                                        <CardContent className="flex-row items-center p-3.5 pt-3.5">
                                            <View className="h-9 w-9 items-center justify-center rounded-xl bg-amber-50">
                                                <Ionicons name="construct-outline" size={18} color={uiColors.warning} />
                                            </View>
                                            <View className="mx-3 flex-1">
                                                <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
                                                    {c.title}
                                                </Text>
                                                <Text className="mt-0.5 text-[11px] text-muted-foreground" numberOfLines={1}>
                                                    Kamar {c.room} • {c.tenant_name} • {c.created_at}
                                                </Text>
                                            </View>
                                            <Badge variant={c.status === 'in_progress' ? 'softWarning' : 'softPrimary'} className="px-2.5 py-0.5">
                                                <Text className="text-[10px]">{c.status === 'in_progress' ? 'Proses' : 'Open'}</Text>
                                            </Badge>
                                        </CardContent>
                                    </TouchableOpacity>
                                </Card>
                            ))}
                        </View>
                    ) : (
                        <Card className="mb-5">
                            <CardContent className="flex-row items-center gap-3 p-4 pt-4">
                                <Ionicons name="shield-checkmark-outline" size={24} color={uiColors.success} />
                                <Text className="flex-1 text-xs font-medium text-muted-foreground">
                                    Tidak ada keluhan fasilitas yang aktif.
                                </Text>
                            </CardContent>
                        </Card>
                    )}

                    <View className="mb-3 flex-row items-center justify-between">
                        <Text className="text-base font-bold text-foreground">Kamar Kosong Siap Huni</Text>
                        <TouchableOpacity onPress={() => router.push('/admin/room')} activeOpacity={0.7}>
                            <Text className="text-xs font-bold text-primary">Kelola Kamar ›</Text>
                        </TouchableOpacity>
                    </View>

                    {vacantRoomsList.length > 0 ? (
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={{ gap: 10, paddingBottom: 4 }}
                            className="mb-5"
                        >
                            {vacantRoomsList.map((r, idx) => (
                                <Card key={r.uuid || idx} className="w-36" asChild>
                                    <TouchableOpacity
                                        onPress={() => router.push('/admin/room')}
                                        activeOpacity={0.8}
                                    >
                                        <CardContent className="p-3.5 pt-3.5">
                                            <View className="mb-2 flex-row items-center justify-between">
                                                <Ionicons name="bed-outline" size={18} color="#6366f1" />
                                                <Badge variant="softSuccess" className="px-2 py-0.5">
                                                    <Text className="text-[10px]">Kosong</Text>
                                                </Badge>
                                            </View>
                                            <Text className="text-sm font-bold text-foreground">Kamar {r.room_number}</Text>
                                            <Text className="mt-0.5 text-xs font-bold text-primary">{formatRupiah(r.price)}</Text>
                                            <Text className="mt-0.5 text-[10px] text-muted-foreground" numberOfLines={1}>
                                                {r.type ? r.type.toUpperCase() : 'STANDARD'}
                                            </Text>
                                        </CardContent>
                                    </TouchableOpacity>
                                </Card>
                            ))}
                        </ScrollView>
                    ) : (
                        <Card className="mb-5">
                            <CardContent className="flex-row items-center gap-3 p-4 pt-4">
                                <Ionicons name="business-outline" size={24} color={uiColors.mutedForeground} />
                                <Text className="flex-1 text-xs font-medium text-muted-foreground">
                                    Semua kamar terisi penuh!
                                </Text>
                            </CardContent>
                        </Card>
                    )}

                    <View className="mb-3 flex-row items-center justify-between">
                        <Text className="text-base font-bold text-foreground">Pembayaran Terbaru</Text>
                        <TouchableOpacity onPress={() => router.push('/admin/verify')} activeOpacity={0.7}>
                            <Text className="text-xs font-bold text-primary">Lihat Semua ›</Text>
                        </TouchableOpacity>
                    </View>

                    {stats?.payment_history?.length > 0 ? (
                        <View className="gap-2.5">
                            {stats.payment_history.map((pay, index) => {
                                const statusLower = (pay.status || '').toLowerCase();
                                const isSuccess =
                                    statusLower === 'paid' ||
                                    statusLower === 'success' ||
                                    statusLower === 'lunas' ||
                                    statusLower === 'approved';
                                const isPending = statusLower === 'pending' || statusLower === 'waiting';

                                const statusColor = isSuccess
                                    ? uiColors.success
                                    : isPending
                                    ? uiColors.warning
                                    : uiColors.destructive;
                                const statusVariant = isSuccess
                                    ? 'softSuccess'
                                    : isPending
                                    ? 'softWarning'
                                    : 'softDestructive';
                                const statusLabel = isSuccess ? 'Lunas' : isPending ? 'Menunggu' : 'Ditolak';
                                const statusIcon = isSuccess
                                    ? 'checkmark-circle'
                                    : isPending
                                    ? 'time'
                                    : 'close-circle';

                                const initials = getInitials(pay.name);

                                return (
                                    <Card key={index} asChild>
                                        <TouchableOpacity
                                            onPress={() => {
                                                setDetailImgFailed(false);
                                                setSelectedPayment(pay);
                                            }}
                                            activeOpacity={0.7}
                                        >
                                            <CardContent className="flex-row items-center p-3.5 pt-3.5">
                                                <View className="h-10 w-10 items-center justify-center rounded-full bg-accent">
                                                    <Text className="text-xs font-bold text-navy-royal">{initials}</Text>
                                                </View>
                                                <View className="mx-3 flex-1">
                                                    <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
                                                        {pay.name}
                                                    </Text>
                                                    <View className="mt-0.5 flex-row items-center gap-1.5">
                                                        <Ionicons name="bed-outline" size={13} color={uiColors.mutedForeground} />
                                                        <Text className="text-[11px] text-muted-foreground">Kamar {pay.room}</Text>
                                                        <Text className="text-[11px] text-muted-foreground">• {pay.date}</Text>
                                                    </View>
                                                </View>
                                                <View className="items-end">
                                                    <Text className="mb-1 text-xs font-bold text-foreground">
                                                        {formatRupiah(pay.amount)}
                                                    </Text>
                                                    <Badge variant={statusVariant} className="gap-1 px-2 py-0.5">
                                                        <Ionicons name={statusIcon} size={11} color={statusColor} />
                                                        <Text className="text-[10px]">{statusLabel}</Text>
                                                    </Badge>
                                                </View>
                                            </CardContent>
                                        </TouchableOpacity>
                                    </Card>
                                );
                            })}
                        </View>
                    ) : (
                        <Card>
                            <CardContent className="items-center py-8 pt-8">
                                <Ionicons name="receipt-outline" size={40} color={uiColors.input} />
                                <Text className="mt-2 text-sm font-bold text-foreground">Belum Ada Transaksi</Text>
                                <Text className="mt-1 text-center text-xs text-muted-foreground">
                                    Transaksi pembayaran terbaru akan otomatis muncul di sini.
                                </Text>
                            </CardContent>
                        </Card>
                    )}

                    <TouchableOpacity
                        className="mt-6 flex-row items-center justify-center gap-2 rounded-2xl border border-border bg-card py-3"
                        onPress={triggerOtaUpdateCheck}
                        activeOpacity={0.75}
                    >
                        <Ionicons name="cloud-download-outline" size={16} color={uiColors.primary} />
                        <Text className="text-xs font-semibold text-primary">
                            Serrata Kost v{getAppVersionLabel()} • Cek Update OTA
                        </Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>

            <SmoothModal
                visible={!!selectedPayment}
                onClose={() => setSelectedPayment(null)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: insets.bottom + 16, maxHeight: '88%' }}
            >
                <View className="mb-3 flex-row items-center justify-between pt-2">
                    <Text className="text-lg font-bold text-foreground">Detail Pembayaran</Text>
                    <TouchableOpacity
                        onPress={() => setSelectedPayment(null)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <Ionicons name="close" size={24} color={uiColors.mutedForeground} />
                    </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 12 }}>
                    {(() => {
                        if (!selectedPayment) return null;
                        const statusRaw = (selectedPayment.status_raw || selectedPayment.status || '').toLowerCase();
                        const isSuccess = statusRaw === 'paid' || statusRaw === 'lunas' || statusRaw === 'verified' || statusRaw === 'success';
                        const isPending = statusRaw === 'pending';
                        const statusColor = isSuccess ? uiColors.success : isPending ? uiColors.warning : uiColors.destructive;
                        const statusVariant = isSuccess ? 'softSuccess' : isPending ? 'softWarning' : 'softDestructive';
                        const statusIcon = isSuccess ? 'checkmark-circle' : isPending ? 'time' : 'close-circle';
                        const statusLabel = isSuccess ? 'Lunas' : isPending ? 'Menunggu Verifikasi' : 'Ditolak';

                        const rawReceipt = selectedPayment.receipt_url || selectedPayment.receipt_file;
                        const primaryReceiptUri = getStorageUrl(rawReceipt);
                        const fallbackReceiptUri = getFallbackStorageUrl(rawReceipt);
                        const receiptUri = detailImgFailed && fallbackReceiptUri ? fallbackReceiptUri : primaryReceiptUri;

                        return (
                            <>
                                <View className="mb-4 items-center rounded-2xl border border-border bg-secondary/40 p-4">
                                    <Text className="text-xs text-muted-foreground">Nominal Pembayaran</Text>
                                    <Text className="mt-1 text-2xl font-extrabold text-foreground">
                                        {formatRupiah(selectedPayment.amount)}
                                    </Text>
                                    <Badge variant={statusVariant} className="mt-2 gap-1 px-3 py-1">
                                        <Ionicons name={statusIcon} size={14} color={statusColor} />
                                        <Text>{statusLabel}</Text>
                                    </Badge>
                                </View>

                                <View className="mb-4 rounded-2xl border border-border bg-card p-4">
                                    <PayRow label="Nama Penghuni" value={selectedPayment.name || '-'} />
                                    <PayRow label="Unit Kamar" value={`Kamar ${selectedPayment.room || '-'}`} />
                                    <PayRow label="Tanggal Bayar" value={selectedPayment.date || '-'} />
                                    {selectedPayment.period_month ? (
                                        <PayRow label="Periode Sewa" value={formatMonthYear(selectedPayment.period_month)} />
                                    ) : null}
                                    <PayRow label="Metode Bayar" value={(selectedPayment.payment_method || 'transfer').toUpperCase()} isLast={!selectedPayment.notes} />
                                    {selectedPayment.notes ? (
                                        <PayRow label="Catatan" value={selectedPayment.notes} isLast />
                                    ) : null}
                                </View>

                                <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                    Bukti Pembayaran
                                </Text>
                                {receiptUri ? (
                                    <TouchableOpacity
                                        className="relative mb-4 h-48 overflow-hidden rounded-2xl border border-border bg-secondary"
                                        onPress={() => setZoomImage(receiptUri)}
                                        activeOpacity={0.8}
                                    >
                                        <Image
                                            source={{ uri: receiptUri }}
                                            className="h-full w-full"
                                            resizeMode="cover"
                                            onError={() => {
                                                if (!detailImgFailed && fallbackReceiptUri) {
                                                    setDetailImgFailed(true);
                                                }
                                            }}
                                        />
                                        <View className="absolute bottom-2.5 right-2.5 flex-row items-center gap-1 rounded-xl bg-slate-900/75 px-3 py-1.5">
                                            <Ionicons name="expand-outline" size={13} color="#ffffff" />
                                            <Text className="text-xs font-semibold text-white">Lihat Foto Bukti</Text>
                                        </View>
                                    </TouchableOpacity>
                                ) : (
                                    <View className="mb-4 items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/50 py-6">
                                        <Ionicons name="image-outline" size={24} color={uiColors.input} />
                                        <Text className="mt-1 text-xs text-muted-foreground">
                                            Tidak ada lampiran bukti pembayaran
                                        </Text>
                                    </View>
                                )}

                                <View className="gap-2.5">
                                    {isPending ? (
                                        <Button
                                            variant="navy"
                                            className="gap-2"
                                            onPress={() => {
                                                setSelectedPayment(null);
                                                router.push('/admin/verify');
                                            }}
                                        >
                                            <Ionicons name="shield-checkmark" size={18} color="#ffffff" />
                                            <Text className="text-xs font-bold text-white">Verifikasi Pembayaran Ini</Text>
                                        </Button>
                                    ) : null}

                                    {selectedPayment.tenant_phone ? (
                                        <Button
                                            variant="outline"
                                            className="gap-2 border-emerald-200 bg-emerald-50"
                                            onPress={() => {
                                                const cleanPhone = selectedPayment.tenant_phone.replace(/\D/g, '');
                                                const waPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;
                                                Linking.openURL(`https://wa.me/${waPhone}`).catch(() => {});
                                            }}
                                        >
                                            <Ionicons name="logo-whatsapp" size={18} color={uiColors.successDark} />
                                            <Text className="text-xs font-bold text-emerald-700">
                                                Hubungi Penghuni via WhatsApp
                                            </Text>
                                        </Button>
                                    ) : null}

                                    <Button variant="secondary" onPress={() => setSelectedPayment(null)}>
                                        <Text className="text-xs font-semibold text-secondary-foreground">Tutup</Text>
                                    </Button>
                                </View>
                            </>
                        );
                    })()}
                </ScrollView>
            </SmoothModal>

            <Modal
                visible={!!zoomImage}
                transparent
                animationType="fade"
                onRequestClose={() => setZoomImage(null)}
                statusBarTranslucent
            >
                <View className="flex-1 items-center justify-center bg-black/95 p-4">
                    <TouchableWithoutFeedback onPress={() => setZoomImage(null)}>
                        <View className="absolute inset-0" />
                    </TouchableWithoutFeedback>
                    <TouchableOpacity
                        style={{ top: insets.top + 16 }}
                        className="absolute right-5 z-10"
                        onPress={() => setZoomImage(null)}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="close-circle" size={40} color="#ffffff" />
                    </TouchableOpacity>
                    {zoomImage ? (
                        <Image source={{ uri: zoomImage }} className="h-[80%] w-full" resizeMode="contain" />
                    ) : null}
                </View>
            </Modal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                confirmText={alertConfig.confirmText}
                cancelText={alertConfig.cancelText}
                onClose={() => setAlertConfig((p) => ({ ...p, visible: false }))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}

const ControlBtn = ({ title, subtitle, icon, color, bgClass, badgeCount = 0, onPress }) => (
    <Card className="w-[31.5%]" asChild>
        <TouchableOpacity onPress={onPress} activeOpacity={0.75}>
            <CardContent className="items-center px-2 py-4 pt-4">
                <View className={`relative mb-2 h-11 w-11 items-center justify-center rounded-2xl ${bgClass}`}>
                    <Ionicons name={icon} size={22} color={color} />
                    {badgeCount > 0 ? (
                        <View className="absolute -right-1.5 -top-1.5 min-w-[20px] items-center justify-center rounded-full bg-destructive px-1 py-0.5">
                            <Text className="text-[10px] font-bold text-white">
                                {badgeCount > 99 ? '99+' : badgeCount}
                            </Text>
                        </View>
                    ) : null}
                </View>
                <Text className="text-center text-xs font-bold text-foreground" numberOfLines={1}>
                    {title}
                </Text>
                {subtitle ? (
                    <Text className="mt-0.5 text-center text-[10px] text-muted-foreground" numberOfLines={1}>
                        {subtitle}
                    </Text>
                ) : null}
            </CardContent>
        </TouchableOpacity>
    </Card>
);

const PayRow = ({ label, value, isLast = false }) => (
    <View className={`flex-row items-center justify-between py-2 ${isLast ? '' : 'border-b border-border'}`}>
        <Text className="text-xs text-muted-foreground">{label}</Text>
        <Text className="flex-1 text-right text-xs font-semibold text-foreground">{value}</Text>
    </View>
);
