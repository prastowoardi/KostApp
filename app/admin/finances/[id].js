import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    Modal,
    Pressable,
    ScrollView,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../components/GlobalAlert';
import LoadingScreen from '../../../components/LoadingScreen';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Separator } from '../../../components/ui/separator';
import api, { clearAuthSession } from '../../../helpers/api';
import { deleteFinanceTransaction } from '../../../helpers/financeApi';
import {
    formatDate,
    formatRupiah,
    getFallbackStorageUrl,
    getStorageUrl,
} from '../../../helpers/formatters';
import { uiColors } from '../../../lib/theme';

export default function FinanceDetail() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { id } = useLocalSearchParams();
    const financeId = Array.isArray(id) ? id[0] : id;

    const [loading, setLoading] = useState(true);
    const [deleting, setDeleting] = useState(false);
    const [item, setItem] = useState(null);
    const [isImageModalVisible, setImageModalVisible] = useState(false);
    const [imageLoading, setImageLoading] = useState(false);
    const [imageError, setImageError] = useState(false);
    const [useFallbackUri, setUseFallbackUri] = useState(false);
    const [modalImageLoading, setModalImageLoading] = useState(false);

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'info',
        isConfirmation: false,
        confirmText: 'OK',
        cancelText: 'Batal',
        onConfirm: () => {},
        onClose: null,
    });

    const navigateBackToList = useCallback(() => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/admin/finances');
        }
    }, [router]);

    const showAlert = useCallback((title, message, type = 'success', afterAck = null) => {
        const closeAndAck = () => {
            setAlertConfig((prev) => ({ ...prev, visible: false }));
            if (afterAck) afterAck();
        };
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
            isConfirmation: false,
            confirmText: 'OK',
            cancelText: 'Batal',
            onConfirm: closeAndAck,
            onClose: closeAndAck,
        });
    }, []);

    const fetchDetail = useCallback(async () => {
        if (!financeId || financeId === 'undefined') return;
        try {
            setLoading(true);
            setImageError(false);
            setUseFallbackUri(false);
            setImageLoading(false);
            const response = await api.get(`/admin/finances/${financeId}`);
            setItem(response.data?.data || response.data);
        } catch (error) {
            console.log('Error fetch finance detail:', error.response?.data || error.message);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            showAlert('Error', 'Data transaksi tidak ditemukan.', 'error', navigateBackToList);
        } finally {
            setLoading(false);
        }
    }, [financeId, navigateBackToList, router, showAlert]);

    useEffect(() => {
        setImageError(false);
        setImageLoading(false);
    }, [financeId]);

    useFocusEffect(
        useCallback(() => {
            fetchDetail();
        }, [fetchDetail])
    );

    const handleDelete = () => {
        const targetId = item?.uuid || item?.id_finance || item?.id || financeId;
        if (!targetId) {
            return showAlert('Gagal', 'ID transaksi tidak valid.', 'error');
        }

        setAlertConfig({
            visible: true,
            title: 'Hapus Transaksi',
            message: 'Apakah Anda yakin ingin menghapus catatan transaksi ini? Tindakan ini tidak dapat dibatalkan.',
            type: 'warning',
            isConfirmation: true,
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            onClose: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
            onConfirm: async () => {
                setAlertConfig((prev) => ({ ...prev, visible: false }));
                setDeleting(true);
                try {
                    await deleteFinanceTransaction(targetId);
                    showAlert('Berhasil', 'Catatan transaksi berhasil dihapus.', 'success', navigateBackToList);
                } catch (error) {
                    console.log('Error delete finance:', error.response?.data || error.message);
                    if (error.response?.status === 401) {
                        await clearAuthSession();
                        router.replace('/');
                        return;
                    }
                    const msg = error.response?.data?.message || 'Terjadi kesalahan saat menghapus data transaksi.';
                    showAlert('Gagal', msg, 'error');
                } finally {
                    setDeleting(false);
                }
            },
        });
    };

    if (loading) {
        return (
            <LoadingScreen
                title="Detail Transaksi"
                message="Memuat rincian transaksi..."
                icon="receipt-outline"
            />
        );
    }

    if (!item) return null;

    const isIncome = item.type === 'income';
    const rawReceipt =
        item.receipt_url ||
        item.receipt_file ||
        item.receipt_path ||
        item.payment?.receipt_file ||
        item.payment?.proof_of_payment ||
        item.payment?.receipt_path ||
        item.payment?.receipt_url;
    const primaryReceiptUri = getStorageUrl(rawReceipt);
    const fallbackReceiptUri = getFallbackStorageUrl(rawReceipt);
    const receiptUri = useFallbackUri && fallbackReceiptUri ? fallbackReceiptUri : primaryReceiptUri;
    const isPdf = typeof receiptUri === 'string' && receiptUri.toLowerCase().includes('.pdf');

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
                <LinearGradient
                    colors={isIncome ? ['#10b981', '#059669'] : ['#ef4444', '#b91c1c']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={{ paddingTop: insets.top + 16 }}
                    className="items-center rounded-b-[32px] px-5 pb-8"
                >
                    <View className="w-full flex-row items-center justify-between">
                        <TouchableOpacity
                            onPress={() => router.back()}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            activeOpacity={0.7}
                            className="h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/15"
                        >
                            <Ionicons name="chevron-back" size={22} color="#ffffff" />
                        </TouchableOpacity>
                        <Text className="text-lg font-bold text-white">Detail Transaksi</Text>
                        <View className="w-10" />
                    </View>

                    <View className="mt-5 h-16 w-16 items-center justify-center rounded-full bg-white shadow-md">
                        <Ionicons
                            name={isIncome ? 'arrow-down-circle' : 'arrow-up-circle'}
                            size={44}
                            color={isIncome ? uiColors.success : uiColors.destructive}
                        />
                    </View>

                    <Text className="mt-3 text-3xl font-extrabold text-white">
                        {isIncome ? '+' : '-'} {formatRupiah(item.amount)}
                    </Text>
                    <Text className="mt-1 text-xs font-semibold text-white/85">
                        {isIncome ? 'Pemasukan Kas' : 'Pengeluaran Kas'}
                    </Text>
                </LinearGradient>

                <View className="mx-auto w-full max-w-[680px] px-5 pt-5">
                    <Card className="mb-5">
                        <CardContent className="p-5 pt-5">
                            <DetailRow label="Deskripsi" value={item.description || item.title || 'Tanpa keterangan'} />
                            <DetailRow label="Kategori" value={item.category || 'Umum'} />
                            <DetailRow label="Tanggal Transaksi" value={formatDate(item.transaction_date)} isLast />

                            <Separator className="my-4" />

                            <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                Bukti Struk / Lampiran
                            </Text>

                            {receiptUri ? (
                                isPdf ? (
                                    <TouchableOpacity
                                        activeOpacity={0.8}
                                        onPress={() => Linking.openURL(receiptUri).catch(() => {})}
                                        className="flex-row items-center rounded-2xl border border-red-200 bg-red-50/70 p-3.5"
                                    >
                                        <View className="h-11 w-11 items-center justify-center rounded-xl bg-red-100">
                                            <Ionicons name="document-text" size={26} color={uiColors.destructive} />
                                        </View>
                                        <View className="mx-3 flex-1">
                                            <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
                                                Dokumen Bukti Transaksi (PDF)
                                            </Text>
                                            <Text className="mt-0.5 text-xs text-muted-foreground">
                                                Ketuk untuk membuka atau mengunduh
                                            </Text>
                                        </View>
                                        <Ionicons name="open-outline" size={20} color={uiColors.mutedForeground} />
                                    </TouchableOpacity>
                                ) : imageError ? (
                                    <View className="items-center rounded-2xl border border-amber-200 bg-amber-50 p-5">
                                        <Ionicons name="alert-circle-outline" size={32} color={uiColors.warning} />
                                        <Text className="mt-2 text-sm font-semibold text-amber-800">
                                            Foto bukti tidak dapat dimuat
                                        </Text>
                                        <View className="mt-3 flex-row flex-wrap justify-center gap-2">
                                            <TouchableOpacity
                                                className="flex-row items-center gap-1 rounded-xl border border-blue-200 bg-white px-3 py-2"
                                                onPress={() => {
                                                    setImageError(false);
                                                    setImageLoading(true);
                                                }}
                                            >
                                                <Ionicons name="refresh-outline" size={15} color={uiColors.primary} />
                                                <Text className="text-xs font-bold text-primary">Coba Lagi</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                className="flex-row items-center gap-1 rounded-xl border border-blue-200 bg-white px-3 py-2"
                                                onPress={() => router.push(`/admin/finances/edit/${financeId}`)}
                                            >
                                                <Ionicons name="create-outline" size={15} color={uiColors.primary} />
                                                <Text className="text-xs font-bold text-primary">Unggah Foto Baru</Text>
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                className="flex-row items-center gap-1 rounded-xl border border-blue-200 bg-white px-3 py-2"
                                                onPress={() => Linking.openURL(receiptUri).catch(() => {})}
                                            >
                                                <Ionicons name="open-outline" size={15} color={uiColors.primary} />
                                                <Text className="text-xs font-bold text-primary">Buka Tautan</Text>
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                ) : (
                                    <TouchableOpacity
                                        activeOpacity={0.9}
                                        onPress={() => setImageModalVisible(true)}
                                        className="relative h-56 overflow-hidden rounded-2xl border border-border bg-secondary"
                                    >
                                        <Image
                                            source={{ uri: receiptUri }}
                                            className="h-full w-full"
                                            resizeMode="contain"
                                            onLoadStart={() => setImageLoading(true)}
                                            onLoadEnd={() => setImageLoading(false)}
                                            onError={() => {
                                                if (!useFallbackUri && fallbackReceiptUri) {
                                                    setUseFallbackUri(true);
                                                } else {
                                                    setImageLoading(false);
                                                    setImageError(true);
                                                }
                                            }}
                                        />
                                        {imageLoading && (
                                            <View className="absolute inset-0 items-center justify-center bg-white/70">
                                                <ActivityIndicator size="small" color={uiColors.primary} />
                                            </View>
                                        )}
                                        <View className="absolute bottom-3 right-3 flex-row items-center gap-1.5 rounded-xl bg-slate-900/75 px-3 py-1.5">
                                            <Ionicons name="expand" size={15} color="#ffffff" />
                                            <Text className="text-xs font-semibold text-white">Ketuk untuk perbesar</Text>
                                        </View>
                                    </TouchableOpacity>
                                )
                            ) : (
                                <View className="items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/50 py-7">
                                    <Ionicons name="image-outline" size={28} color={uiColors.input} />
                                    <Text className="mt-1.5 text-xs text-muted-foreground">
                                        Tidak ada bukti transaksi yang diunggah.
                                    </Text>
                                </View>
                            )}

                            <Separator className="my-4" />

                            <Text className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                Informasi Tambahan
                            </Text>
                            <Text className="text-xs text-secondary-foreground">
                                ID Transaksi: #{item.uuid || item.id_finance || item.id}
                            </Text>
                            <Text className="mt-1 text-xs text-secondary-foreground">
                                Waktu Input: {formatDate(item.created_at, true)}
                            </Text>
                        </CardContent>
                    </Card>

                    <View className="gap-3">
                        <Button
                            className="h-[52px] overflow-hidden rounded-2xl p-0"
                            onPress={() => router.push(`/admin/finances/edit/${financeId}`)}
                        >
                            <LinearGradient
                                colors={['#0f172a', '#1e3a8a']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                className="h-full w-full flex-row items-center justify-center gap-2"
                            >
                                <Ionicons name="create-outline" size={18} color="#ffffff" />
                                <Text className="text-sm font-bold text-white">Edit Transaksi</Text>
                            </LinearGradient>
                        </Button>

                        <Button
                            variant="outline"
                            className="h-12 gap-2 rounded-2xl border-red-200 bg-red-50"
                            onPress={handleDelete}
                            disabled={deleting}
                        >
                            {deleting ? (
                                <ActivityIndicator size="small" color={uiColors.destructive} />
                            ) : (
                                <>
                                    <Ionicons name="trash-outline" size={18} color={uiColors.destructive} />
                                    <Text className="text-sm font-bold text-destructive">Hapus Catatan Ini</Text>
                                </>
                            )}
                        </Button>

                        <Button
                            variant="secondary"
                            className="h-12 gap-2 rounded-2xl"
                            onPress={() => router.back()}
                        >
                            <Ionicons name="arrow-back-outline" size={18} color="#475569" />
                            <Text className="text-sm font-semibold text-slate-600">Kembali</Text>
                        </Button>
                    </View>
                </View>
            </ScrollView>

            <Modal
                visible={isImageModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setImageModalVisible(false)}
                statusBarTranslucent
            >
                <Pressable
                    className="flex-1 items-center justify-center bg-slate-900/80 p-5"
                    onPress={() => setImageModalVisible(false)}
                >
                    <View
                        className="w-full max-w-[480px] rounded-3xl bg-card p-5 shadow-2xl"
                        onStartShouldSetResponder={() => true}
                    >
                        <View className="mb-3 flex-row items-start justify-between">
                            <View className="flex-1 pr-2">
                                <Badge variant="softPrimary" className="mb-1.5 self-start px-2.5 py-0.5">
                                    <Text className="text-[10px]">Serrata Kost</Text>
                                </Badge>
                                <View className="flex-row items-center gap-2">
                                    <Text className="text-base font-bold text-foreground">Detail Kwitansi</Text>
                                    <Badge variant="muted" className="px-2 py-0.5">
                                        <Text className="text-[10px]">
                                            {item.payment?.invoice_number || `INV-${item.id || ''}`}
                                        </Text>
                                    </Badge>
                                </View>
                            </View>
                            <TouchableOpacity
                                onPress={() => setImageModalVisible(false)}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                                <Ionicons name="close" size={24} color={uiColors.subtleForeground} />
                            </TouchableOpacity>
                        </View>

                        <View className="mb-4 h-80 overflow-hidden rounded-2xl border border-dashed border-input bg-secondary/40 p-2">
                            {receiptUri ? (
                                <View className="flex-1 items-center justify-center">
                                    <Image
                                        source={{ uri: receiptUri }}
                                        className="h-full w-full"
                                        resizeMode="contain"
                                        onLoadStart={() => setModalImageLoading(true)}
                                        onLoadEnd={() => setModalImageLoading(false)}
                                    />
                                    {modalImageLoading && (
                                        <View className="absolute inset-0 items-center justify-center bg-white/70">
                                            <ActivityIndicator size="large" color={uiColors.primary} />
                                        </View>
                                    )}
                                </View>
                            ) : null}
                        </View>

                        <View className="flex-row gap-2.5">
                            <Button
                                className="flex-[1.5] gap-1.5"
                                onPress={() => Linking.openURL(receiptUri).catch(() => {})}
                            >
                                <Ionicons name="download-outline" size={16} color="#ffffff" />
                                <Text className="text-xs font-bold text-white">Download Kwitansi</Text>
                            </Button>
                            <Button
                                variant="secondary"
                                className="flex-1"
                                onPress={() => setImageModalVisible(false)}
                            >
                                <Text className="text-xs font-semibold text-secondary-foreground">Tutup</Text>
                            </Button>
                        </View>
                    </View>
                </Pressable>
            </Modal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                isConfirmation={alertConfig.isConfirmation}
                confirmText={alertConfig.confirmText}
                cancelText={alertConfig.cancelText}
                onClose={alertConfig.onClose || (() => setAlertConfig((prev) => ({ ...prev, visible: false })))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}

const DetailRow = ({ label, value, isLast = false }) => (
    <View className={`flex-row items-start justify-between gap-4 ${isLast ? '' : 'mb-3'}`}>
        <Text className="text-xs font-medium text-muted-foreground">{label}</Text>
        <Text className="flex-1 text-right text-sm font-semibold text-foreground">{value}</Text>
    </View>
);
