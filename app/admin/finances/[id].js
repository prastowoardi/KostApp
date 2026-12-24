import { Ionicons } from '@expo/vector-icons';
import FetchErrorState from '../../../components/FetchErrorState';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    ScrollView,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../components/GlobalAlert';
import LoadingScreen from '../../../components/LoadingScreen';
import SmoothModal from '../../../components/SmoothModal';
import api, { clearAuthSession } from '../../../helpers/api';
import { deleteFinanceTransaction } from '../../../helpers/financeApi';
import { formatRupiah, formatDate, getStorageUrl, getFallbackStorageUrl } from '../../../helpers/formatters';
import styles from '../../../styles/adminFinanceDetail.styles';

export default function FinanceDetail() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { id } = useLocalSearchParams();
    const financeId = Array.isArray(id) ? id[0] : id;

    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);
    const requestIdRef = useRef(0);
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
        if (!financeId || financeId === 'undefined') {
            setFetchError('ID transaksi tidak valid.');
            setLoading(false);
            return;
        }
        const reqId = ++requestIdRef.current;
        try {
            setFetchError(null);
            setLoading(true);
            setImageError(false);
            setUseFallbackUri(false);
            setImageLoading(false);
            const response = await api.get(`/admin/finances/${financeId}`);
            if (requestIdRef.current !== reqId) return;
            setItem(response.data?.data || response.data);
        } catch (error) {
            if (requestIdRef.current !== reqId) return;
            console.log('Error fetch finance detail:', error.response?.data || error.message);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            setFetchError(error.response?.data?.message || 'Gagal memuat detail transaksi. Periksa koneksi Anda.');
        } finally {
            if (requestIdRef.current === reqId) setLoading(false);
        }
    }, [financeId, router]);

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

    if (!item) {
        return (
            <FetchErrorState
                centered
                title="Gagal Memuat Transaksi"
                message={fetchError || 'Data transaksi tidak ditemukan.'}
                onRetry={financeId && financeId !== 'undefined' ? fetchDetail : undefined}
                onBack={navigateBackToList}
                retryAccessibilityLabel="Coba muat ulang detail transaksi"
            />
        );
    }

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
        <View style={styles.container}>
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
                {/* Header Gradient */}
                <LinearGradient
                    colors={isIncome ? ['#10b981', '#059669'] : ['#ef4444', '#b91c1c']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={[styles.header, { paddingTop: insets.top + 16 }]}
                >
                    <View style={styles.headerTop}>
                        <TouchableOpacity
                            onPress={navigateBackToList}
                            style={styles.backBtn}
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            activeOpacity={0.7}
                            accessibilityRole="button"
                            accessibilityLabel="Kembali"
                        >
                            <Ionicons name="chevron-back" size={24} color="white" />
                        </TouchableOpacity>
                        <Text style={styles.headerTitle}>Detail Transaksi</Text>
                        <View style={{ width: 40 }} />
                    </View>

                    <View style={styles.iconCircle}>
                        <Ionicons
                            name={isIncome ? 'arrow-down-circle' : 'arrow-up-circle'}
                            size={44}
                            color={isIncome ? '#10b981' : '#ef4444'}
                        />
                    </View>

                    <Text style={styles.headerAmount}>
                        {isIncome ? '+' : '-'} {formatRupiah(item.amount)}
                    </Text>
                    <Text style={styles.headerType}>
                        {isIncome ? 'Pemasukan Kas' : 'Pengeluaran Kas'}
                    </Text>
                </LinearGradient>

                {/* Detail Card */}
                <View style={styles.detailCardWrap}>
                <View style={styles.detailCard}>
                    <DetailRow label="Deskripsi" value={item.description || item.title || 'Tanpa keterangan'} />
                    <DetailRow label="Kategori" value={item.category || 'Umum'} />
                    <DetailRow label="Tanggal Transaksi" value={formatDate(item.transaction_date)} />

                    <View style={styles.divider} />

                    {/* Receipt Evidence */}
                    <Text style={styles.label}>Bukti Struk / Lampiran</Text>
                    {receiptUri ? (
                        isPdf ? (
                            <TouchableOpacity
                                activeOpacity={0.8}
                                onPress={() => Linking.openURL(receiptUri).catch(() => {})}
                                style={styles.pdfWrapper}
                            >
                                <View style={styles.pdfIconContainer}>
                                    <Ionicons name="document-text" size={28} color="#ef4444" />
                                </View>
                                <View style={styles.pdfInfo}>
                                    <Text style={styles.pdfTitle} numberOfLines={1}>Dokumen Bukti Transaksi (PDF)</Text>
                                    <Text style={styles.pdfSub}>Ketuk untuk membuka atau mengunduh</Text>
                                </View>
                                <Ionicons name="open-outline" size={20} color="#64748b" />
                            </TouchableOpacity>
                        ) : imageError ? (
                            <View style={styles.imageErrorContainer}>
                                <Ionicons name="alert-circle-outline" size={32} color="#f59e0b" />
                                <Text style={styles.imageErrorText}>Foto bukti tidak dapat dimuat</Text>
                                <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 4 }}>
                                    <TouchableOpacity
                                        style={styles.openExternalBtn}
                                        onPress={() => {
                                            setImageError(false);
                                            setImageLoading(true);
                                        }}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons name="refresh-outline" size={15} color="#2563eb" />
                                        <Text style={styles.openExternalText}>Coba Lagi</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.openExternalBtn}
                                        onPress={() => router.push(`/admin/finances/edit/${financeId}`)}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons name="create-outline" size={15} color="#2563eb" />
                                        <Text style={styles.openExternalText}>Unggah Foto Baru</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.openExternalBtn}
                                        onPress={() => Linking.openURL(receiptUri).catch(() => {})}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons name="open-outline" size={15} color="#2563eb" />
                                        <Text style={styles.openExternalText}>Buka Tautan</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : (
                            <View>
                                <TouchableOpacity
                                    activeOpacity={0.9}
                                    onPress={() => setImageModalVisible(true)}
                                    style={styles.imageWrapper}
                                >
                                    <Image
                                        source={{ uri: receiptUri }}
                                        style={styles.evidenceImage}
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
                                        <View style={styles.imageLoadingOverlay}>
                                            <ActivityIndicator size="small" color="#2563eb" />
                                        </View>
                                    )}
                                    <View style={styles.zoomOverlay}>
                                        <Ionicons name="expand" size={16} color="white" />
                                        <Text style={styles.zoomText}>Ketuk untuk perbesar</Text>
                                    </View>
                                </TouchableOpacity>
                            </View>
                        )
                    ) : (
                        <View style={styles.noImage}>
                            <Ionicons name="image-outline" size={28} color="#cbd5e1" />
                            <Text style={styles.noImageText}>Tidak ada bukti transaksi yang diunggah.</Text>
                        </View>
                    )}

                    <View style={styles.divider} />

                    <Text style={styles.label}>Informasi Tambahan</Text>
                    <Text style={styles.noteText}>ID Transaksi: #{item.uuid || item.id_finance || item.id}</Text>
                    <Text style={styles.noteText}>Waktu Input: {formatDate(item.created_at, true)}</Text>
                </View>
                </View>

                {/* Action Buttons */}
                <View style={styles.actionContainer}>
                    <TouchableOpacity
                        style={styles.editBtn}
                        onPress={() => router.push(`/admin/finances/edit/${financeId}`)}
                        activeOpacity={0.8}
                    >
                        <LinearGradient
                            colors={['#0f172a', '#1e3a8a']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.editGradient}
                        >
                            <Ionicons name="create-outline" size={18} color="#ffffff" />
                            <Text style={styles.editText}>Edit Transaksi</Text>
                        </LinearGradient>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.deleteBtn, deleting && { opacity: 0.7 }]}
                        onPress={handleDelete}
                        disabled={deleting}
                        activeOpacity={0.8}
                    >
                        {deleting ? (
                            <ActivityIndicator size="small" color="#ef4444" />
                        ) : (
                            <>
                                <Ionicons name="trash-outline" size={18} color="#ef4444" />
                                <Text style={styles.deleteText}>Hapus Catatan Ini</Text>
                            </>
                        )}
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={styles.backActionBtn}
                        onPress={navigateBackToList}
                        activeOpacity={0.8}
                    >
                        <Ionicons name="arrow-back-outline" size={18} color="#475569" />
                        <Text style={styles.backActionText}>Kembali</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>

            {/* Modal Image Zoom */}
            <SmoothModal
                visible={isImageModalVisible}
                onClose={() => setImageModalVisible(false)}
                type="center"
                contentStyle={{ padding: 20, maxWidth: 480, borderRadius: 24 }}
            >
                        <View style={styles.modalHeader}>
                            <View style={styles.modalHeaderLeft}>
                                <View style={styles.modalBadge}>
                                    <Text style={styles.modalBadgeText}>Serrata Kost</Text>
                                </View>
                                <View style={styles.modalTitleRow}>
                                    <Text style={styles.modalTitle}>Detail Kwitansi</Text>
                                    <View style={styles.modalInvoiceBadge}>
                                        <Text style={styles.modalInvoiceText}>
                                            {item.payment?.invoice_number || `INV-${item.id || ''}`}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                            <TouchableOpacity
                                onPress={() => setImageModalVisible(false)}
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            >
                                <Ionicons name="close" size={24} color="#94a3b8" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.modalDashedWrap}>
                            <View style={styles.modalImageInner}>
                                {receiptUri ? (
                                    <>
                                        <Image
                                            source={{ uri: receiptUri }}
                                            style={styles.fullImage}
                                            resizeMode="contain"
                                            onLoadStart={() => setModalImageLoading(true)}
                                            onLoadEnd={() => setModalImageLoading(false)}
                                        />
                                        {modalImageLoading && (
                                            <View style={styles.imageLoadingOverlay}>
                                                <ActivityIndicator size="large" color="#2563eb" />
                                            </View>
                                        )}
                                    </>
                                ) : null}
                            </View>
                        </View>

                        <View style={styles.modalFooterActions}>
                            <TouchableOpacity
                                style={styles.btnDownload}
                                onPress={() => Linking.openURL(receiptUri).catch(() => {})}
                                activeOpacity={0.8}
                            >
                                <Ionicons name="download-outline" size={16} color="#ffffff" />
                                <Text style={styles.btnDownloadText}>Download Kwitansi</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.btnClose}
                                onPress={() => setImageModalVisible(false)}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.btnCloseText}>Tutup</Text>
                            </TouchableOpacity>
                        </View>
            </SmoothModal>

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

const DetailRow = ({ label, value }) => (
    <View style={styles.row}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
    </View>
);
