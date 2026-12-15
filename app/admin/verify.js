import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Modal,
    RefreshControl,
    StatusBar,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import LoadingScreen from '../../components/LoadingScreen';
import ScreenHeader from '../../components/ScreenHeader';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Separator } from '../../components/ui/separator';
import api, { clearAuthSession } from '../../helpers/api';
import {
    formatDate,
    formatRupiah,
    getFallbackStorageUrl,
    getStorageUrl,
} from '../../helpers/formatters';
import { uiColors } from '../../lib/theme';

export default function VerifyPayment() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [payments, setPayments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedImg, setSelectedImg] = useState(null);
    const [processingId, setProcessingId] = useState(null);
    const [refreshing, setRefreshing] = useState(false);

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'success',
        onConfirm: () => {},
    });

    const showAlert = (title, message, type = 'success', onConfirm = null) => {
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
            onConfirm: () => {
                setAlertConfig(prev => ({ ...prev, visible: false }));
                if (onConfirm) onConfirm();
            },
        });
    };

    const fetchPendingPayments = useCallback(async () => {
        try {
            const response = await api.get('/admin/payments/pending');
            setPayments(response.data || []);
        } catch (error) {
            console.log('Error Fetch Pending Payments:', error.message);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [router]);

    useFocusEffect(
        useCallback(() => {
            fetchPendingPayments();
        }, [fetchPendingPayments])
    );

    const handleAction = async (item, actionType) => {
        const apiStatus = actionType === 'approve' ? 'approved' : 'rejected';
        const targetId = item.uuid || item.id;
        const tenantName = item.tenant?.user?.name || item.tenant?.name || 'Penghuni';

        const actionText = actionType === 'approve' ? 'menyetujui' : 'menolak';

        setAlertConfig({
            visible: true,
            title: actionType === 'approve' ? 'Verifikasi Pembayaran' : 'Tolak Pembayaran',
            message: `Apakah Anda yakin ingin *${actionText}* pembayaran dari *${tenantName}* sebesar *${formatRupiah(item.amount || item.total)}*?`,
            type: 'confirmation',
            onConfirm: async () => {
                setAlertConfig(prev => ({ ...prev, visible: false }));
                setProcessingId(targetId);

                try {
                    await api.post(`/admin/payments/${targetId}/verify`, { status: apiStatus });

                    showAlert(
                        'Berhasil',
                        `Pembayaran berhasil ${actionType === 'approve' ? 'diverifikasi' : 'ditolak'}.`,
                        'success',
                        fetchPendingPayments
                    );
                } catch (e) {
                    console.log('Verify Error:', e.response?.data || e.message);
                    const errorMsg = e.response?.data?.message || 'Gagal memproses verifikasi.';
                    showAlert('Gagal', errorMsg, 'error');
                } finally {
                    setProcessingId(null);
                }
            },
        });
    };

    const renderItem = ({ item }) => {
        const targetId = item.uuid || item.id;
        const isProcessing = processingId === targetId;

        return (
            <Card className="mb-4">
                <CardContent className="p-4 pt-4">
                    <View className="flex-row items-center justify-between gap-2">
                        <View className="flex-1 flex-row items-center">
                            <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
                                <Ionicons name="person" size={18} color={uiColors.primary} />
                            </View>
                            <View className="ml-2.5 flex-1">
                                <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
                                    {item.tenant?.user?.name || item.tenant?.name || 'Penghuni'}
                                </Text>
                                <Text className="text-xs text-muted-foreground" numberOfLines={1}>
                                    Kamar {item.room?.room_number || '-'} {item.invoice_number ? `• #${item.invoice_number}` : ''}
                                </Text>
                            </View>
                        </View>
                        <Badge variant="softWarning">
                            <Text>Menunggu</Text>
                        </Badge>
                    </View>

                    <Separator className="my-3.5" />

                    <View className="mb-1.5 flex-row items-center justify-between">
                        <Text className="text-xs text-muted-foreground">Jumlah Tagihan</Text>
                        <Text className="text-base font-extrabold text-primary">
                            {formatRupiah(item.amount || item.total)}
                        </Text>
                    </View>

                    <View className="mb-1.5 flex-row items-center justify-between">
                        <Text className="text-xs text-muted-foreground">Tanggal Bayar</Text>
                        <Text className="text-xs font-semibold text-foreground">
                            {formatDate(item.payment_date || item.created_at)}
                        </Text>
                    </View>

                    {item.notes ? (
                        <View className="mt-1 flex-row items-start justify-between gap-4">
                            <Text className="text-xs text-muted-foreground">Catatan</Text>
                            <Text className="flex-1 text-right text-xs font-medium text-secondary-foreground">
                                {item.notes}
                            </Text>
                        </View>
                    ) : null}

                    <View className="mt-3.5">
                        <VerifyReceiptPreview
                            rawReceipt={item.receipt_file || item.proof_of_payment}
                            onZoom={(uri) => setSelectedImg(uri)}
                        />
                    </View>

                    <View className="mt-4 flex-row gap-2.5">
                        <Button
                            variant="outline"
                            className="flex-1 gap-1.5 border-red-200 bg-red-50"
                            onPress={() => handleAction(item, 'reject')}
                            disabled={isProcessing}
                        >
                            <Ionicons name="close-circle-outline" size={18} color={uiColors.destructive} />
                            <Text className="text-xs font-bold text-destructive">Tolak</Text>
                        </Button>

                        <Button
                            variant="success"
                            className="flex-[1.4] gap-1.5"
                            onPress={() => handleAction(item, 'approve')}
                            disabled={isProcessing}
                        >
                            {isProcessing ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                            ) : (
                                <>
                                    <Ionicons name="checkmark-circle-outline" size={18} color="#ffffff" />
                                    <Text className="text-xs font-bold text-white">Terima / Lunas</Text>
                                </>
                            )}
                        </Button>
                    </View>
                </CardContent>
            </Card>
        );
    };

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScreenHeader title="Verifikasi Pembayaran" />

            {loading ? (
                <LoadingScreen
                    title="Verifikasi Tagihan"
                    message="Memuat tagihan menunggu verifikasi..."
                    icon="checkmark-circle-outline"
                    fullscreen={false}
                />
            ) : (
                <FlatList
                    data={payments}
                    keyExtractor={(item) => (item.uuid || item.id || Math.random()).toString()}
                    renderItem={renderItem}
                    contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, flexGrow: 1 }}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => {
                                setRefreshing(true);
                                fetchPendingPayments();
                            }}
                            colors={[uiColors.primary]}
                            tintColor={uiColors.primary}
                        />
                    }
                    ListEmptyComponent={
                        <View className="flex-1 items-center justify-center py-16">
                            <View className="mb-4 h-20 w-20 items-center justify-center rounded-full bg-emerald-50">
                                <Ionicons name="checkmark-done" size={44} color={uiColors.success} />
                            </View>
                            <Text className="text-lg font-bold text-foreground">Semua Beres!</Text>
                            <Text className="mt-1.5 max-w-[260px] text-center text-sm text-muted-foreground">
                                Tidak ada pembayaran yang menunggu verifikasi saat ini.
                            </Text>
                        </View>
                    }
                />
            )}

            <Modal
                visible={!!selectedImg}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedImg(null)}
                statusBarTranslucent
            >
                <View className="flex-1 items-center justify-center bg-black/95 p-4">
                    <TouchableWithoutFeedback onPress={() => setSelectedImg(null)}>
                        <View className="absolute inset-0" />
                    </TouchableWithoutFeedback>
                    <TouchableOpacity
                        style={{ top: insets.top + 16 }}
                        className="absolute right-5 z-10"
                        onPress={() => setSelectedImg(null)}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="close-circle" size={40} color="#ffffff" />
                    </TouchableOpacity>
                    {selectedImg ? (
                        <Image source={{ uri: selectedImg }} className="h-[80%] w-full" resizeMode="contain" />
                    ) : null}
                </View>
            </Modal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onClose={() => setAlertConfig(p => ({ ...p, visible: false }))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}

const VerifyReceiptPreview = ({ rawReceipt, onZoom }) => {
    const primary = getStorageUrl(rawReceipt);
    const fallback = getFallbackStorageUrl(rawReceipt);
    const [imgUri, setImgUri] = useState(primary);

    if (!imgUri) {
        return (
            <View className="items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/50 py-6">
                <Ionicons name="image-outline" size={24} color={uiColors.subtleForeground} />
                <Text className="mt-1 text-xs text-muted-foreground">Tidak ada lampiran bukti bayar</Text>
            </View>
        );
    }

    return (
        <TouchableOpacity
            className="relative h-44 overflow-hidden rounded-2xl border border-border bg-secondary"
            onPress={() => onZoom(imgUri)}
            activeOpacity={0.8}
        >
            <Image
                source={{ uri: imgUri }}
                className="h-full w-full"
                resizeMode="cover"
                onError={() => {
                    if (fallback && imgUri !== fallback) {
                        setImgUri(fallback);
                    }
                }}
            />
            <View className="absolute bottom-2.5 right-2.5 flex-row items-center gap-1 rounded-xl bg-slate-900/75 px-3 py-1.5">
                <Ionicons name="expand-outline" size={14} color="#ffffff" />
                <Text className="text-xs font-semibold text-white">Lihat Bukti</Text>
            </View>
        </TouchableOpacity>
    );
};
