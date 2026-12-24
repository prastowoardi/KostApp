import { Ionicons } from '@expo/vector-icons';
import FetchErrorState from '../../../components/FetchErrorState';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../components/GlobalAlert';
import KeyboardAwareView from '../../../components/KeyboardAwareView';
import api, { clearAuthSession } from '../../../helpers/api';
import { formatDate, getStorageUrl, getFallbackStorageUrl } from '../../../helpers/formatters';
import styles from '../../../styles/adminComplaintDetail.styles';

const STATUS_OPTIONS = [
    { key: 'open', label: 'Baru (Open)', color: '#3b82f6', bg: '#eff6ff' },
    { key: 'in_progress', label: 'Diproses', color: '#f59e0b', bg: '#fffbeb' },
    { key: 'resolved', label: 'Selesai', color: '#10b981', bg: '#ecfdf5' },
    { key: 'closed', label: 'Ditutup', color: '#64748b', bg: '#f1f5f9' },
];

export default function AdminComplaintDetail() {
    const insets = useSafeAreaInsets();
    const { id } = useLocalSearchParams();
    const complaintId = Array.isArray(id) ? id[0] : id;
    const router = useRouter();

    const [complaint, setComplaint] = useState(null);
    const [loading, setLoading] = useState(true);
    const [fetchError, setFetchError] = useState(null);
    const [updating, setUpdating] = useState(false);
    const [adminResponse, setAdminResponse] = useState('');
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedImg, setSelectedImg] = useState(null);
    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'success',
        onConfirm: () => {},
        onClose: null,
    });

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
            onConfirm: closeAndAck,
            onClose: closeAndAck,
        });
    }, []);

    const fetchDetail = useCallback(async () => {
        if (!complaintId || complaintId === 'undefined') {
            setFetchError(null);
            setLoading(false);
            return;
        }
        try {
            setFetchError(null);
            const res = await api.get(`/admin/complaints/${complaintId}`);
            if (res.data?.data) {
                setComplaint(res.data.data);
                setAdminResponse(res.data.data.response || '');
            }
        } catch (e) {
            console.log('Error fetch complaint detail:', e.response?.data || e.message);
            if (e.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            setFetchError(e.response?.data?.message || 'Gagal memuat detail laporan. Periksa koneksi Anda.');
        } finally {
            setLoading(false);
        }
    }, [complaintId, router]);

    useEffect(() => {
        fetchDetail();
    }, [fetchDetail]);

    const handleUpdate = async (newStatus) => {
        setUpdating(true);
        try {
            await api.post(`/admin/complaints/${complaintId}/respond`, {
                status: newStatus,
                response: adminResponse,
            });

            await fetchDetail();
            showAlert('Berhasil', 'Status laporan telah diperbarui.', 'success');
        } catch (e) {
            console.log('Update Complaint Error:', e.response?.data || e.message);
            if (e.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            showAlert('Gagal', e.response?.data?.message || 'Gagal memperbarui laporan.', 'error');
        } finally {
            setUpdating(false);
        }
    };

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color="#2563eb" />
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
                <Ionicons name="document-text-outline" size={50} color="#94a3b8" />
                <Text style={styles.notFoundText}>Data laporan tidak ditemukan.</Text>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Text style={styles.backButtonText}>Kembali</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const currentStatusConfig =
        STATUS_OPTIONS.find((s) => s.key === complaint.status) || STATUS_OPTIONS[0];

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
                    <Text style={styles.headerTitle}>Detail Komplain</Text>
                    <View style={{ width: 40 }} />
                </View>
            </LinearGradient>

            <KeyboardAwareView style={{ flex: 1 }}>
                <ScrollView
                    contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 30 }]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    {/* Tenant Card */}
                    <View style={styles.tenantCard}>
                        <View style={styles.tenantAvatar}>
                            <Ionicons name="person" size={24} color="#2563eb" />
                        </View>
                        <View style={{ marginLeft: 12, flex: 1, paddingRight: 8 }}>
                            <Text style={styles.tenantName} numberOfLines={1}>
                                {complaint.tenant?.user?.name || complaint.tenant?.name || 'Penghuni'}
                            </Text>
                            <Text style={styles.roomSub} numberOfLines={1}>
                                Kamar {complaint.room?.room_number || '-'} • Dilaporkan {formatDate(complaint.created_at, true)}
                            </Text>
                        </View>
                    <View style={[styles.statusBadge, { backgroundColor: currentStatusConfig.bg }]}>
                        <Text style={[styles.statusBadgeText, { color: currentStatusConfig.color }]}>
                            {currentStatusConfig.label}
                        </Text>
                    </View>
                </View>

                {/* Complaint Details */}
                <View style={styles.mainCard}>
                    <View style={styles.tagRow}>
                        <View style={styles.categoryPill}>
                            <Text style={styles.categoryText}>
                                {complaint.category ? complaint.category.toUpperCase() : 'UMUM'}
                            </Text>
                        </View>
                        {complaint.priority ? (
                            <View
                                style={[
                                    styles.priorityPill,
                                    {
                                        backgroundColor:
                                            complaint.priority === 'high'
                                                ? '#fef2f2'
                                                : complaint.priority === 'medium'
                                                ? '#fffbeb'
                                                : '#ecfdf5',
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.priorityText,
                                        {
                                            color:
                                                complaint.priority === 'high'
                                                    ? '#ef4444'
                                                    : complaint.priority === 'medium'
                                                    ? '#d97706'
                                                    : '#10b981',
                                        },
                                    ]}
                                >
                                    Prioritas: {complaint.priority.toUpperCase()}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    <Text style={styles.complaintTitle}>{complaint.title}</Text>
                    <Text style={styles.complaintDesc}>{complaint.description}</Text>

                    {/* Image Attachments */}
                    <Text style={styles.sectionHeading}>Foto Lampiran</Text>
                    <View style={styles.imageGrid}>
                        {complaint.images && complaint.images.length > 0 ? (
                            complaint.images.map((img, index) => (
                                <ComplaintThumb
                                    key={img?.uuid || img?.id || (typeof img === 'string' ? img : index)}
                                    img={img}
                                    onZoom={(uri) => {
                                        setSelectedImg(uri);
                                        setModalVisible(true);
                                    }}
                                />
                            ))
                        ) : (
                            <View style={styles.noImageBox}>
                                <Ionicons name="images-outline" size={24} color="#94a3b8" />
                                <Text style={styles.noImageText}>Tidak ada foto lampiran</Text>
                            </View>
                        )}
                    </View>
                </View>

                {/* Respond & Status Section */}
                <View style={styles.respondCard}>
                    <Text style={styles.respondTitle}>Tanggapan & Solusi Pengelola</Text>
                    <TextInput
                        style={styles.textInput}
                        placeholder="Tuliskan respon atau solusi yang diambil..."
                        placeholderTextColor="#64748b"
                        multiline
                        numberOfLines={4}
                        value={adminResponse}
                        onChangeText={setAdminResponse}
                        textAlignVertical="top"
                    />

                    <Text style={styles.changeStatusLabel}>Ubah Status Laporan:</Text>
                    <View style={styles.actionGrid}>
                        <TouchableOpacity
                            style={[styles.statusBtn, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}
                            onPress={() => handleUpdate('in_progress')}
                            disabled={updating}
                        >
                            <Ionicons name="time-outline" size={16} color="#2563eb" />
                            <Text style={[styles.statusBtnText, { color: '#2563eb' }]}>Sedang Diproses</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.statusBtn, { backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' }]}
                            onPress={() => handleUpdate('resolved')}
                            disabled={updating}
                        >
                            <Ionicons name="checkmark-circle-outline" size={16} color="#059669" />
                            <Text style={[styles.statusBtnText, { color: '#059669' }]}>Selesaikan</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.statusBtn, { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }]}
                            onPress={() => handleUpdate('closed')}
                            disabled={updating}
                        >
                            <Ionicons name="close-circle-outline" size={16} color="#475569" />
                            <Text style={[styles.statusBtnText, { color: '#475569' }]}>Tutup</Text>
                        </TouchableOpacity>
                    </View>

                    {updating ? (
                        <ActivityIndicator size="small" color="#2563eb" style={{ marginTop: 12 }} />
                    ) : null}
                </View>
                </ScrollView>
            </KeyboardAwareView>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onClose={alertConfig.onClose || (() => setAlertConfig((prev) => ({ ...prev, visible: false })))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}

const ComplaintThumb = ({ img, onZoom }) => {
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
            style={styles.imageThumb}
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
            <View style={styles.zoomIconWrap}>
                <Ionicons name="expand" size={14} color="#ffffff" />
            </View>
        </TouchableOpacity>
    );
};
