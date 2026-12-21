import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Modal,
    RefreshControl,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import LoadingScreen from '../../components/LoadingScreen';
import api, { clearAuthSession } from '../../helpers/api';
import { formatRupiah, formatDate, getStorageUrl, getFallbackStorageUrl } from '../../helpers/formatters';
import styles from '../../styles/adminVerify.styles';

export default function VerifyPayment() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [payments, setPayments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedImg, setSelectedImg] = useState(null);
    const [processingId, setProcessingId] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [fetchError, setFetchError] = useState(null);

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
            setFetchError(null);
            const response = await api.get('/admin/payments/pending');
            setPayments(response.data || []);
        } catch (error) {
            console.log('Error Fetch Pending Payments:', error.message);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            setFetchError(error.response?.data?.message || 'Gagal memuat daftar pembayaran. Periksa koneksi Anda.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [router]);

    useEffect(() => {
        fetchPendingPayments();
    }, [fetchPendingPayments]);

    const handleAction = async (item, actionType) => {
        // Backend accepts 'approved' or 'rejected'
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
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <View style={styles.headerLeft}>
                        <View style={styles.avatarPill}>
                            <Ionicons name="person" size={16} color="#2563eb" />
                        </View>
                        <View style={{ marginLeft: 10, flex: 1 }}>
                            <Text style={styles.tenantName} numberOfLines={1}>
                                {item.tenant?.user?.name || item.tenant?.name || 'Penghuni'}
                            </Text>
                            <Text style={styles.roomBadge} numberOfLines={1}>
                                Kamar {item.room?.room_number || '-'} • {item.invoice_number ? `#${item.invoice_number}` : ''}
                            </Text>
                        </View>
                    </View>
                    <View style={styles.statusPill}>
                        <Text style={styles.statusPillText}>Menunggu</Text>
                    </View>
                </View>

                <View style={styles.divider} />

                <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Jumlah Tagihan</Text>
                    <Text style={styles.amountText}>{formatRupiah(item.amount || item.total)}</Text>
                </View>

                <View style={styles.infoRow}>
                    <Text style={styles.infoLabel}>Tanggal Bayar</Text>
                    <Text style={styles.infoValue}>{formatDate(item.payment_date || item.created_at)}</Text>
                </View>

                {item.notes ? (
                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>Catatan</Text>
                        <Text style={styles.infoValue}>{item.notes}</Text>
                    </View>
                ) : null}

                {/* BUKTI BAYAR THUMBNAIL */}
                <VerifyReceiptPreview
                    rawReceipt={item.receipt_url || item.receipt_file || item.proof_of_payment}
                    onZoom={(uri) => setSelectedImg(uri)}
                />

                {/* ACTION BUTTONS */}
                <View style={styles.actionButtons}>
                    <TouchableOpacity
                        style={[styles.btn, styles.btnReject]}
                        onPress={() => handleAction(item, 'reject')}
                        disabled={isProcessing}
                    >
                        <Ionicons name="close-circle-outline" size={18} color="#ef4444" />
                        <Text style={styles.btnTextReject}>Tolak</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.btn, styles.btnApprove]}
                        onPress={() => handleAction(item, 'approve')}
                        disabled={isProcessing}
                    >
                        {isProcessing ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <>
                                <Ionicons name="checkmark-circle-outline" size={18} color="#ffffff" />
                                <Text style={styles.btnTextApprove}>Terima / Lunas</Text>
                            </>
                        )}
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            {/* HEADER */}
            <LinearGradient
                colors={['#0f172a', '#1e293b', '#1e3a8a']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.header, { paddingTop: insets.top + 16 }]}
            >
                <View style={styles.headerTop}>
                    <TouchableOpacity
                        onPress={() => router.back()}
                        style={styles.backBtn}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityRole="button"
                        accessibilityLabel="Kembali"
                    >
                        <Ionicons name="chevron-back" size={24} color="white" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Verifikasi Pembayaran</Text>
                    <View style={{ width: 40 }} />
                </View>
            </LinearGradient>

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
                    keyExtractor={(item, idx) => String(item.uuid || item.id || idx)}
                    renderItem={renderItem}
                    contentContainerStyle={[styles.listContainer, { paddingBottom: insets.bottom + 24 }]}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => {
                                setRefreshing(true);
                                fetchPendingPayments();
                            }}
                            colors={['#2563eb']}
                            tintColor="#2563eb"
                        />
                    }
                    ListEmptyComponent={
                        fetchError ? (
                            <View style={styles.emptyContainer}>
                                <View style={[styles.emptyIconCircle, { backgroundColor: '#fef2f2' }]}>
                                    <Ionicons name="cloud-offline-outline" size={44} color="#b91c1c" />
                                </View>
                                <Text style={styles.emptyTitle}>Gagal Memuat Data</Text>
                                <Text style={styles.emptySubtitle}>{fetchError}</Text>
                                <TouchableOpacity
                                    onPress={() => {
                                        setLoading(true);
                                        fetchPendingPayments();
                                    }}
                                    accessibilityRole="button"
                                    accessibilityLabel="Coba muat ulang pembayaran"
                                    style={{ marginTop: 14, minHeight: 44, paddingHorizontal: 20, backgroundColor: '#1e3a8a', borderRadius: 12, justifyContent: 'center', alignItems: 'center' }}
                                >
                                    <Text style={{ color: '#ffffff', fontWeight: '700', fontSize: 14 }}>Coba Lagi</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.emptyContainer}>
                                <View style={styles.emptyIconCircle}>
                                    <Ionicons name="checkmark-done" size={48} color="#047857" />
                                </View>
                                <Text style={styles.emptyTitle}>Semua Beres!</Text>
                                <Text style={styles.emptySubtitle}>Tidak ada pembayaran yang menunggu verifikasi saat ini.</Text>
                            </View>
                        )
                    }
                />
            )}

            {/* MODAL ZOOM GAMBAR */}
            <Modal
                visible={!!selectedImg}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setSelectedImg(null)}
                statusBarTranslucent
            >
                <View style={styles.modalBg}>
                    <TouchableWithoutFeedback onPress={() => setSelectedImg(null)}>
                        <View style={StyleSheet.absoluteFillObject} />
                    </TouchableWithoutFeedback>
                    <TouchableOpacity
                        style={[styles.closeBtn, { top: insets.top + 16 }]}
                        onPress={() => setSelectedImg(null)}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel="Tutup pratinjau gambar"
                    >
                        <Ionicons name="close-circle" size={40} color="#ffffff" />
                    </TouchableOpacity>
                    {selectedImg ? (
                        <Image source={{ uri: selectedImg }} style={styles.fullImg} resizeMode="contain" />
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

    useEffect(() => {
        setImgUri(primary);
    }, [primary]);

    if (!imgUri) {
        return (
            <View style={styles.noReceiptBox}>
                <Ionicons name="image-outline" size={24} color="#94a3b8" />
                <Text style={styles.noReceiptText}>Tidak ada lampiran bukti bayar</Text>
            </View>
        );
    }

    return (
        <TouchableOpacity
            style={styles.receiptPreview}
            onPress={() => onZoom(imgUri)}
            activeOpacity={0.8}
        >
            <Image
                source={{ uri: imgUri }}
                style={styles.receiptImage}
                resizeMode="cover"
                onError={() => {
                    if (fallback && imgUri !== fallback) {
                        setImgUri(fallback);
                    }
                }}
            />
            <View style={styles.zoomBadge}>
                <Ionicons name="expand-outline" size={16} color="#ffffff" />
                <Text style={styles.zoomText}>Lihat Bukti</Text>
            </View>
        </TouchableOpacity>
    );
};
