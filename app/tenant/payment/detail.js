import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    Image,
    Linking,
    Modal,
    ScrollView,
    StatusBar,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LoadingScreen from '../../../components/LoadingScreen';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Separator } from '../../../components/ui/separator';
import api, { clearAuthSession } from '../../../helpers/api';
import {
    formatDate,
    formatMonthYear,
    formatRupiah,
    getFallbackStorageUrl,
    getStorageUrl,
} from '../../../helpers/formatters';
import { uiColors } from '../../../lib/theme';

const OWNER_WHATSAPP = 'https://wa.me/6285111203521';

export default function PaymentDetail() {
    const insets = useSafeAreaInsets();
    const { id } = useLocalSearchParams();
    const router = useRouter();

    const [payment, setPayment] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selectedImg, setSelectedImg] = useState(null);
    const [imgLoadFailed, setImgLoadFailed] = useState(false);

    const handleBack = () => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/tenant/dashboard');
        }
    };

    const fetchDetail = useCallback(async () => {
        try {
            const response = await api.get(`/tenant/payments/${id}`);
            setPayment(response.data?.data || response.data);
        } catch (error) {
            console.log('Error fetch payment detail:', error.response?.data || error.message);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
            }
        } finally {
            setLoading(false);
        }
    }, [id, router]);

    useEffect(() => {
        fetchDetail();
    }, [fetchDetail]);

    if (loading) {
        return <LoadingScreen title="Detail Bukti Bayar" message="Memuat detail pembayaran..." icon="receipt-outline" />;
    }

    if (!payment) {
        return (
            <View className="flex-1 items-center justify-center bg-background p-6">
                <Ionicons name="receipt-outline" size={56} color={uiColors.input} />
                <Text className="mt-3 text-lg font-bold text-foreground">Data Pembayaran Tidak Ditemukan</Text>
                <Button className="mt-5 px-6" onPress={handleBack}>
                    <Text className="font-bold text-white">Kembali</Text>
                </Button>
            </View>
        );
    }

    const statusLower = (payment.status || '').toLowerCase();
    const isPaid = statusLower === 'paid' || statusLower === 'lunas' || statusLower === 'verified';
    const isPending = statusLower === 'pending';

    const statusColor = isPaid ? uiColors.success : isPending ? uiColors.warning : uiColors.destructive;
    const statusVariant = isPaid ? 'softSuccess' : isPending ? 'softWarning' : 'softDestructive';
    const statusLabel = isPaid
        ? 'Pembayaran Lunas'
        : isPending
        ? 'Menunggu Verifikasi'
        : 'Pembayaran Tertunda / Ditolak';

    const rawReceipt = payment.receipt_url || payment.receipt_file || payment.proof_of_payment;
    const initialReceiptUri = getStorageUrl(rawReceipt);
    const fallbackReceiptUri = getFallbackStorageUrl(rawReceipt);
    const receiptUri = imgLoadFailed && fallbackReceiptUri ? fallbackReceiptUri : initialReceiptUri;

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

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

            <LinearGradient
                colors={isPaid ? ['#10b981', '#059669'] : ['#0f172a', '#1e293b', '#1e3a8a']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ paddingTop: insets.top + 16 }}
                className="rounded-b-[30px] px-5 pb-8"
            >
                <View className="flex-row items-center justify-between">
                    <TouchableOpacity
                        onPress={handleBack}
                        className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
                    >
                        <Ionicons name="chevron-back" size={22} color="#ffffff" />
                    </TouchableOpacity>
                    <Text className="text-lg font-bold text-white">Detail Bukti Bayar</Text>
                    <View className="w-10" />
                </View>

                <View className="mt-5 items-center">
                    <View
                        className={`mb-3 h-16 w-16 items-center justify-center rounded-full ${
                            isPaid ? 'bg-emerald-50' : 'bg-amber-50'
                        }`}
                    >
                        <Ionicons
                            name={isPaid ? 'checkmark-circle' : isPending ? 'time' : 'alert-circle'}
                            size={38}
                            color={statusColor}
                        />
                    </View>
                    <Text className="text-xl font-bold text-white">{statusLabel}</Text>
                    <Text className="mt-1 text-center text-xs text-white/80">
                        {isPaid
                            ? 'Transaksi Anda telah diverifikasi oleh pengelola.'
                            : isPending
                            ? 'Bukti bayar Anda sedang ditinjau oleh pengelola.'
                            : 'Mohon konfirmasi kembali kepada pengelola kost.'}
                    </Text>
                </View>
            </LinearGradient>

            <ScrollView
                contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
                showsVerticalScrollIndicator={false}
            >
                <Card className="mx-auto mb-4 w-full max-w-[680px]">
                    <CardContent className="p-5 pt-5">
                        <View className="flex-row items-center justify-between">
                            <Text className="text-base font-bold text-foreground">
                                #{payment.invoice_number || 'INV-000'}
                            </Text>
                            <Badge variant={statusVariant}>
                                <Text>{isPaid ? 'LUNAS' : isPending ? 'PENDING' : 'DITOLAK'}</Text>
                            </Badge>
                        </View>

                        <Separator className="my-4" />

                        <ReceiptRow label="Penghuni" value={payment.tenant?.user?.name || payment.tenant?.name || '-'} />
                        <ReceiptRow label="Unit Kamar" value={`Kamar ${payment.room?.room_number || '-'}`} />
                        <ReceiptRow label="Periode Sewa" value={formatMonthYear(payment.period_month)} />
                        <ReceiptRow label="Tanggal Bayar" value={formatDate(payment.payment_date || payment.created_at)} />
                        <ReceiptRow label="Metode Bayar" value={(payment.payment_method || 'transfer').toUpperCase()} />

                        {payment.verified_at ? (
                            <ReceiptRow label="Diverifikasi Pada" value={formatDate(payment.verified_at, true)} />
                        ) : null}

                        {payment.notes ? <ReceiptRow label="Catatan" value={payment.notes} /> : null}

                        <Separator className="my-4" />

                        <View className="flex-row items-center justify-between">
                            <Text className="text-sm font-bold text-foreground">Total Pembayaran</Text>
                            <Text style={{ color: statusColor }} className="text-xl font-extrabold">
                                {formatRupiah(payment.total || payment.amount || 0)}
                            </Text>
                        </View>
                    </CardContent>
                </Card>

                <Card className="mx-auto mb-5 w-full max-w-[680px]">
                    <CardContent className="p-5 pt-5">
                        <Text className="mb-3 text-sm font-bold text-foreground">Lampiran Bukti Transfer</Text>
                        {receiptUri ? (
                            <TouchableOpacity
                                className="relative h-56 overflow-hidden rounded-2xl border border-border bg-secondary"
                                onPress={() => setSelectedImg(receiptUri)}
                                activeOpacity={0.8}
                            >
                                <Image
                                    source={{ uri: receiptUri }}
                                    className="h-full w-full"
                                    resizeMode="cover"
                                    onError={() => {
                                        if (!imgLoadFailed && fallbackReceiptUri) {
                                            setImgLoadFailed(true);
                                        }
                                    }}
                                />
                                <View className="absolute bottom-3 right-3 flex-row items-center gap-1.5 rounded-xl bg-slate-900/75 px-3 py-1.5">
                                    <Ionicons name="expand-outline" size={14} color="#ffffff" />
                                    <Text className="text-xs font-semibold text-white">Lihat Foto Bukti</Text>
                                </View>
                            </TouchableOpacity>
                        ) : (
                            <View className="items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/50 py-8">
                                <Ionicons name="image-outline" size={26} color={uiColors.input} />
                                <Text className="mt-1.5 text-xs text-muted-foreground">
                                    Tidak ada lampiran bukti transfer
                                </Text>
                            </View>
                        )}
                    </CardContent>
                </Card>

                <Button
                    className="mx-auto h-[52px] w-full max-w-[680px] gap-2 rounded-2xl bg-[#16a34a]"
                    onPress={() => Linking.openURL(OWNER_WHATSAPP).catch(() => {})}
                >
                    <Ionicons name="logo-whatsapp" size={20} color="#ffffff" />
                    <Text className="text-sm font-bold text-white">Hubungi Pengelola Kost</Text>
                </Button>
            </ScrollView>
        </View>
    );
}

const ReceiptRow = ({ label, value }) => (
    <View className="mb-2.5 flex-row items-start justify-between gap-4">
        <Text className="text-xs font-medium text-muted-foreground">{label}</Text>
        <Text className="flex-1 text-right text-xs font-semibold text-foreground">{value}</Text>
    </View>
);
