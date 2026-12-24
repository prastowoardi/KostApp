import { Ionicons } from '@expo/vector-icons';
import FetchErrorState from '../../components/FetchErrorState';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import api, { clearAuthSession } from '../../helpers/api';
import { formatDate, getStorageUrl, getFallbackStorageUrl } from '../../helpers/formatters';
import styles from '../../styles/complaintDetail.styles';

export default function ComplaintDetailScreen() {
    const insets = useSafeAreaInsets();
    const { id } = useLocalSearchParams();
    const complaintId = Array.isArray(id) ? id[0] : id;
    const router = useRouter();
    const requestIdRef = useRef(0);

    const [complaint, setComplaint] = useState(null);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedImg, setSelectedImg] = useState(null);

    const fetchDetail = useCallback(async () => {
        const reqId = ++requestIdRef.current;
        if (!complaintId || complaintId === 'undefined') {
            setComplaint(null);
            setFetchError('ID laporan tidak valid.');
            setLoading(false);
            return;
        }
        try {
            setLoading(true);
            setComplaint(null);
            setFetchError(null);
            const res = await api.get(`/complaints/${complaintId}`);
            if (requestIdRef.current !== reqId) return;
            setComplaint(res.data?.data || res.data);
        } catch (e) {
            if (requestIdRef.current !== reqId) return;
            console.log('Error fetch tenant complaint detail:', e.response?.data || e.message);
            if (e.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            setFetchError(e.response?.data?.message || 'Gagal memuat detail laporan. Periksa koneksi Anda.');
        } finally {
            if (requestIdRef.current === reqId) {
                setLoading(false);
            }
        }
    }, [complaintId, router]);

    useEffect(() => {
        fetchDetail();
    }, [fetchDetail]);

    const getStatusStyle = (status) => {
        switch (status?.toLowerCase()) {
            case 'open':
                return { label: 'Terkirim (Menunggu)', color: '#2563eb', bg: '#eff6ff' };
            case 'in_progress':
                return { label: 'Sedang Ditangani', color: '#b45309', bg: '#fffbeb' };
            case 'resolved':
                return { label: 'Selesai', color: '#047857', bg: '#ecfdf5' };
            case 'closed':
                return { label: 'Ditutup', color: '#64748b', bg: '#f1f5f9' };
            default:
                return { label: status || 'Diproses', color: '#2563eb', bg: '#eff6ff' };
        }
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#1e3a8a" />
                <Text style={styles.loadingText}>Memuat detail laporan...</Text>
            </View>
        );
    }

    if (!complaint) {
        if (fetchError) {
            return (
                <FetchErrorState
                    centered
                    title="Gagal Memuat Laporan"
                    message={fetchError}
                    onRetry={() => {
                        setLoading(true);
                        fetchDetail();
                    }}
                    onBack={() => router.back()}
                    retryAccessibilityLabel="Coba muat ulang detail laporan"
                />
            );
        }
        return (
            <View style={styles.center}>
                <Ionicons name="alert-circle-outline" size={56} color="#94a3b8" />
                <Text style={styles.emptyTitle}>Laporan Tidak Ditemukan</Text>
                <TouchableOpacity
                    onPress={() => router.back()}
                    style={styles.retryBtn}
                    accessibilityRole="button"
                >
                    <Text style={styles.retryBtnText}>Kembali</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const statusStyle = getStatusStyle(complaint.status);

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            {/* Modal Image Zoom */}
            <Modal
                visible={modalVisible}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setModalVisible(false)}
                statusBarTranslucent
            >
                <View style={styles.modalBg}>
                    <TouchableWithoutFeedback onPress={() => setModalVisible(false)}>
                        <View style={StyleSheet.absoluteFillObject} />
                    </TouchableWithoutFeedback>
                    <TouchableOpacity
                        style={[styles.closeBtn, { top: insets.top + 16 }]}
                        onPress={() => setModalVisible(false)}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel="Tutup tampilan foto"
                    >
                        <Ionicons name="close-circle" size={40} color="white" />
                    </TouchableOpacity>
                    {selectedImg ? (
                        <Image source={{ uri: selectedImg }} style={styles.fullImg} resizeMode="contain" />
                    ) : null}
                </View>
            </Modal>

            {/* Header */}
            <LinearGradient
                colors={['#0f172a', '#1e293b', '#1e3a8a']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.header, { paddingTop: insets.top + 16 }]}
            >
                <View style={styles.headerTop}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Kembali">
                        <Ionicons name="chevron-back" size={24} color="white" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Detail Laporan Keluhan</Text>
                    <View style={{ width: 40 }} />
                </View>
            </LinearGradient>

            <ScrollView
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 30 }]}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.mainCard}>
                    {/* Status & Category */}
                    <View style={styles.statusRow}>
                        <View style={styles.categoryPill}>
                            <Text style={styles.categoryBadge}>
                                {complaint.category ? complaint.category.toUpperCase() : 'UMUM'}
                            </Text>
                        </View>
                        <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                            <Text style={[styles.statusText, { color: statusStyle.color }]}>
                                {statusStyle.label}
                            </Text>
                        </View>
                    </View>

                    <Text style={styles.title}>{complaint.title}</Text>

                    <View style={styles.infoRow}>
                        <Ionicons name="time-outline" size={15} color="#94a3b8" />
                        <Text style={styles.dateText}>{formatDate(complaint.created_at, true)}</Text>
                    </View>

                    <View style={styles.divider} />

                    <Text style={styles.label}>Rincian Keluhan</Text>
                    <Text style={styles.description}>{complaint.description}</Text>

                    {/* Admin Response Box */}
                    {complaint.response ? (
                        <View style={styles.responseBox}>
                            <View style={styles.responseHeader}>
                                <Ionicons name="chatbubble-ellipses" size={18} color="#10b981" />
                                <Text style={styles.responseTitle}>Tanggapan Pengelola Kost:</Text>
                            </View>
                            <Text style={styles.responseText}>{complaint.response}</Text>
                        </View>
                    ) : null}

                    <View style={styles.divider} />

                    {/* Lampiran Foto */}
                    <Text style={styles.label}>Foto Bukti Lampiran</Text>
                    <View style={styles.imageGrid}>
                    {complaint.images && complaint.images.length > 0 ? (
                        complaint.images.map((img, index) => {
                            const rawKey = typeof img === 'string'
                                ? img
                                : (img?.uuid || img?.id || img?.image_path || img?.path || img?.url || img?.uri);
                            return (
                                <ComplaintTenantThumb
                                    key={rawKey || index}
                                    img={img}
                                    onZoom={(uri) => {
                                        setSelectedImg(uri);
                                        setModalVisible(true);
                                    }}
                                />
                            );
                        })
                    ) : (
                            <View style={styles.noImage}>
                                <Ionicons name="image-outline" size={28} color="#cbd5e1" />
                                <Text style={styles.noImageText}>Tidak ada foto lampiran</Text>
                            </View>
                        )}
                    </View>
                </View>
            </ScrollView>
        </View>
    );
}

const ComplaintTenantThumb = ({ img, onZoom }) => {
    const rawPath = typeof img === 'string' ? img : (img?.image_path || img?.path || img?.url || img?.uri);
    const primary = getStorageUrl(rawPath);
    const fallback = getFallbackStorageUrl(rawPath);
    const [uri, setUri] = useState(primary);

    useEffect(() => {
        setUri(primary);
    }, [primary]);

    if (!uri) return null;

    return (
        <TouchableOpacity
            style={styles.imageWrapper}
            onPress={() => onZoom(uri)}
            activeOpacity={0.8}
        >
            <Image
                source={{ uri }}
                style={styles.img}
                resizeMode="cover"
                onError={() => {
                    if (fallback && uri !== fallback) {
                        setUri(fallback);
                    }
                }}
            />
            <View style={styles.zoomBadge}>
                <Ionicons name="expand" size={14} color="#ffffff" />
            </View>
        </TouchableOpacity>
    );
};
