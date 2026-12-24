import { Ionicons } from '@expo/vector-icons';
import FetchErrorState from '../../components/FetchErrorState';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Modal,
    Platform,
    RefreshControl,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import KeyboardAwareView from '../../components/KeyboardAwareView';
import LoadingScreen from '../../components/LoadingScreen';
import SmoothModal from '../../components/SmoothModal';
import api, { clearAuthSession } from '../../helpers/api';
import {
    formatRupiah,
    getFallbackStorageUrl,
    getStorageUrl,
} from '../../helpers/formatters';
import styles from '../../styles/adminRoom.styles';

const MAX_ROOM_IMAGES = 5;

const STATUS_CONFIG = {
    available: { bg: '#ecfdf5', text: '#10b981', label: 'TERSEDIA' },
    occupied: { bg: '#fffbeb', text: '#f59e0b', label: 'TERISI' },
    maintenance: { bg: '#fef2f2', text: '#ef4444', label: 'MAINTENANCE' },
};

const TYPE_LABELS = {
    singlenoac: 'Single Non-AC',
    singleac: 'Single AC',
    shared: 'Campur (Shared)',
};

const parseRoomImages = (rawImages) => {
    let parsed = rawImages;
    for (let i = 0; i < 2 && typeof parsed === 'string'; i++) {
        try {
            parsed = JSON.parse(parsed);
        } catch {
            break;
        }
    }
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => typeof item === 'string' && item.trim() !== '');
};

const getFacilityKey = (facility) => {
    if (!facility) return '';
    return String(facility.uuid || facility.id || '');
};

const getImageMimeType = (filename) => {
    const ext = filename.split('.').pop()?.toLowerCase();
    if (ext === 'png') return 'image/png';
    if (ext === 'webp') return 'image/webp';
    return 'image/jpeg';
};

const RoomStorageImage = ({ path, style, onPress }) => {
    const primary = getStorageUrl(path);
    const fallback = getFallbackStorageUrl(path);
    const [uri, setUri] = useState(primary);

    useEffect(() => {
        setUri(primary);
    }, [primary]);

    if (!uri) return null;

    const img = (
        <Image
            source={{ uri }}
            style={style}
            resizeMode="cover"
            onError={() => {
                if (fallback && uri !== fallback) {
                    setUri(fallback);
                }
            }}
        />
    );

    if (onPress) {
        return (
            <TouchableOpacity activeOpacity={0.85} onPress={() => onPress(uri)} style={{ width: '100%', height: '100%' }}>
                {img}
            </TouchableOpacity>
        );
    }

    return img;
};

export default function RoomManagement() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [rooms, setRooms] = useState([]);
    const [allFacilities, setAllFacilities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [fetchError, setFetchError] = useState(null);
    const [saving, setSaving] = useState(false);
    const [filterStatus, setFilterStatus] = useState('all');

    const [detailVisible, setDetailVisible] = useState(false);
    const [formModalVisible, setFormModalVisible] = useState(false);
    const [editMode, setEditMode] = useState(true);
    const [selectedRoom, setSelectedRoom] = useState(null);
    const [zoomImageUri, setZoomImageUri] = useState(null);
    const detailRequestIdRef = useRef(0);
    const mutatingRoomRef = useRef(false);
    const activeRoomIdRef = useRef(null);
    activeRoomIdRef.current = selectedRoom?.uuid || selectedRoom?.id || null;

    const [form, setForm] = useState({
        room_number: '',
        type: 'singleac',
        price: '',
        capacity: '1',
        status: 'available',
        size: '',
        description: '',
    });
    const [selectedFacilityIds, setSelectedFacilityIds] = useState([]);
    const [keepImages, setKeepImages] = useState([]);
    const [newImages, setNewImages] = useState([]);
    const [formError, setFormError] = useState('');

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'success',
        isConfirmation: false,
        confirmText: 'OK',
        cancelText: 'Batal',
        onConfirm: () => {},
    });

    const showAlert = useCallback((title, message, type = 'success', onConfirm = null, extra = {}) => {
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
            isConfirmation: type === 'confirmation' || Boolean(extra.isConfirmation),
            confirmText: extra.confirmText || 'OK',
            cancelText: extra.cancelText || 'Batal',
            onConfirm: () => {
                setAlertConfig((p) => ({ ...p, visible: false }));
                if (onConfirm) onConfirm();
            },
        });
    }, []);

    const fetchData = useCallback(async () => {
        try {
            setFetchError(null);
            const [roomsRes, facilitiesRes] = await Promise.all([
                api.get('/admin/rooms'),
                api.get('/admin/rooms/facilities').catch(() => ({ data: { data: [] } })),
            ]);

            setRooms(roomsRes.data?.data || roomsRes.data || []);
            setAllFacilities(facilitiesRes.data?.data || facilitiesRes.data || []);
        } catch (error) {
            console.log('Error fetch rooms:', error);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            setFetchError(error.response?.data?.message || 'Gagal memuat data kamar. Periksa koneksi Anda.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [router]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    const openDetail = async (room) => {
        if (!room) return;
        const reqId = ++detailRequestIdRef.current;
        setSelectedRoom(room);
        setDetailVisible(true);
        try {
            const roomId = room.uuid || room.id;
            const res = await api.get(`/admin/rooms/${roomId}`);
            if (detailRequestIdRef.current !== reqId) return;
            if (res.data?.data) {
                setSelectedRoom(res.data.data);
            }
        } catch (e) {
            if (detailRequestIdRef.current !== reqId) return;
            console.log('Error fetch room detail:', e.response?.data || e.message);
        }
    };

    const openCreate = () => {
        detailRequestIdRef.current += 1;
        setEditMode(false);
        setSelectedRoom(null);
        setForm({
            room_number: '',
            type: 'singleac',
            price: '',
            capacity: '1',
            status: 'available',
            size: '',
            description: '',
        });
        setSelectedFacilityIds([]);
        setKeepImages([]);
        setNewImages([]);
        setFormError('');
        setFormModalVisible(true);
    };

    const openEdit = (room) => {
        if (!room) return;
        detailRequestIdRef.current += 1;
        setEditMode(true);
        setSelectedRoom(room);
        setForm({
            room_number: room.room_number || '',
            type: room.type || 'singleac',
            price: room.price ? room.price.toString() : '',
            capacity: room.capacity ? room.capacity.toString() : '1',
            status: room.status || 'available',
            size: room.size !== null && room.size !== undefined ? room.size.toString() : '',
            description: room.description || '',
        });
        setSelectedFacilityIds(
            Array.isArray(room.facilities)
                ? room.facilities.map(getFacilityKey).filter(Boolean)
                : []
        );
        setKeepImages(parseRoomImages(room.images));
        setNewImages([]);
        setFormError('');
        setDetailVisible(false);
        setFormModalVisible(true);
    };

    const toggleFacility = (facilityKey) => {
        setSelectedFacilityIds((prev) =>
            prev.includes(facilityKey)
                ? prev.filter((id) => id !== facilityKey)
                : [...prev, facilityKey]
        );
    };

    const totalImagesCount = keepImages.length + newImages.length;
    const remainingImageSlots = Math.max(0, MAX_ROOM_IMAGES - totalImagesCount);

    const pickRoomImages = async () => {
        if (remainingImageSlots <= 0) {
            setFormError(`Maksimal total ${MAX_ROOM_IMAGES} foto per kamar.`);
            return;
        }

        try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
                setFormError('Aplikasi memerlukan izin galeri untuk memilih foto kamar.');
                return;
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsMultipleSelection: true,
                selectionLimit: remainingImageSlots,
                quality: 0.7,
            });

            if (!result.canceled && result.assets?.length) {
                setFormError('');
                const picked = result.assets.slice(0, remainingImageSlots).map((asset, idx) => ({
                    uri: asset.uri,
                    name: asset.fileName || `room_${Date.now()}_${idx}.jpg`,
                    mimeType: asset.mimeType || getImageMimeType(asset.fileName || asset.uri || 'room.jpg'),
                }));
                setNewImages((prev) => [...prev, ...picked].slice(0, MAX_ROOM_IMAGES - keepImages.length));
            }
        } catch (e) {
            console.log('Pick room image error:', e);
            setFormError('Gagal memilih foto dari galeri.');
        }
    };

    const takeRoomPhoto = async () => {
        if (remainingImageSlots <= 0) {
            setFormError(`Maksimal total ${MAX_ROOM_IMAGES} foto per kamar.`);
            return;
        }

        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
                setFormError('Aplikasi memerlukan izin kamera untuk mengambil foto kamar.');
                return;
            }

            const result = await ImagePicker.launchCameraAsync({
                quality: 0.7,
            });

            if (!result.canceled && result.assets?.[0]?.uri) {
                setFormError('');
                const asset = result.assets[0];
                const filename = asset.fileName || `room_${Date.now()}.jpg`;
                setNewImages((prev) => [
                    ...prev,
                    {
                        uri: asset.uri,
                        name: filename,
                        mimeType: asset.mimeType || getImageMimeType(filename),
                    },
                ]);
            }
        } catch (e) {
            console.log('Camera room error:', e);
            setFormError('Gagal mengambil foto dari kamera.');
        }
    };

    const removeKeepImage = (index) => {
        setKeepImages((prev) => prev.filter((_, i) => i !== index));
    };

    const removeNewImage = (index) => {
        setNewImages((prev) => prev.filter((_, i) => i !== index));
    };

    const handleSave = async () => {
        setFormError('');

        const cleanPrice = parseInt(form.price.toString().replace(/\D/g, ''), 10);
        const cleanCapacity = parseInt(form.capacity, 10);

        if (!form.room_number.trim() || !cleanPrice) {
            setFormError('Nomor kamar dan harga wajib diisi.');
            return;
        }
        if (!cleanCapacity || cleanCapacity < 1) {
            setFormError('Kapasitas kamar minimal 1 orang.');
            return;
        }
        if (keepImages.length + newImages.length > MAX_ROOM_IMAGES) {
            setFormError(`Maksimal total ${MAX_ROOM_IMAGES} foto kamar.`);
            return;
        }

        setSaving(true);
        try {
            const formData = new FormData();
            formData.append('room_number', form.room_number.trim());
            formData.append('type', form.type);
            formData.append('price', String(cleanPrice));
            formData.append('capacity', String(cleanCapacity));
            formData.append('status', form.status);

            const trimmedSize = form.size.toString().trim();
            if (trimmedSize !== '') {
                const parsedSize = parseFloat(trimmedSize.replace(',', '.'));
                if (isNaN(parsedSize) || parsedSize < 0) {
                    setFormError('Luas kamar harus berupa angka yang valid.');
                    setSaving(false);
                    return;
                }
                formData.append('size', String(parsedSize));
            } else {
                formData.append('size', '');
            }

            formData.append('description', form.description || '');
            formData.append('sync_facilities', '1');
            selectedFacilityIds.forEach((facId) => {
                formData.append('facilities[]', facId);
            });

            if (editMode) {
                formData.append('sync_images', '1');
                keepImages.forEach((imgPath) => {
                    formData.append('keep_images[]', imgPath);
                });
            }

            for (let i = 0; i < newImages.length; i++) {
                const item = newImages[i];
                const filename = item.name || `room_${Date.now()}_${i}.jpg`;
                const mimeType = item.mimeType || getImageMimeType(filename);

                if (Platform.OS === 'web') {
                    const response = await fetch(item.uri);
                    const blob = await response.blob();
                    formData.append('new_images[]', blob, filename);
                } else {
                    formData.append('new_images[]', {
                        uri: item.uri,
                        name: filename,
                        type: mimeType,
                    });
                }
            }

            if (editMode) {
                const roomId = selectedRoom?.uuid || selectedRoom?.id;
                await api.post(`/admin/rooms/${roomId}`, formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                setFormModalVisible(false);
                fetchData();
                showAlert('Berhasil', 'Data kamar berhasil diperbarui.', 'success');
            } else {
                await api.post('/admin/rooms', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                setFormModalVisible(false);
                fetchData();
                showAlert('Berhasil', 'Kamar baru berhasil ditambahkan.', 'success');
            }
        } catch (e) {
            console.log('Save Room Error:', e.response?.data || e.message);
            const firstErr = e.response?.data?.errors
                ? Object.values(e.response.data.errors).flat()[0]
                : null;
            const msg = firstErr || e.response?.data?.message || 'Gagal menyimpan data kamar.';
            setFormError(msg);
        } finally {
            setSaving(false);
        }
    };

    const handleStatusChange = async (room, newStatus) => {
        if (!room || mutatingRoomRef.current) return;
        mutatingRoomRef.current = true;
        try {
            const roomId = room.uuid || room.id;
            await api.put(`/admin/rooms/${roomId}/status`, { status: newStatus });

            setSelectedRoom((prev) =>
                prev && (prev.uuid || prev.id) === roomId ? { ...prev, status: newStatus } : prev
            );
            fetchData();
            showAlert('Berhasil', `Status kamar diubah ke ${STATUS_CONFIG[newStatus]?.label || newStatus}`, 'success');
        } catch (e) {
            showAlert('Gagal', e.response?.data?.message || 'Gagal mengubah status kamar.', 'error');
        } finally {
            mutatingRoomRef.current = false;
        }
    };

    const confirmDeleteRoom = (room) => {
        if (!room) return;
        if (room?.active_tenant) {
            showAlert(
                'Tidak Dapat Dihapus',
                'Kamar yang masih memiliki penghuni aktif tidak dapat dihapus.',
                'warning'
            );
            return;
        }

        showAlert(
            'Hapus Kamar?',
            `Yakin ingin menghapus Kamar ${room?.room_number}? Data dan foto kamar akan dihapus.`,
            'confirmation',
            async () => {
                if (mutatingRoomRef.current) return;
                mutatingRoomRef.current = true;
                try {
                    const roomId = room.uuid || room.id;
                    await api.delete(`/admin/rooms/${roomId}`);
                    if (activeRoomIdRef.current === roomId) {
                        setDetailVisible(false);
                    }
                    fetchData();
                    showAlert('Berhasil', `Kamar ${room.room_number} berhasil dihapus.`, 'success');
                } catch (e) {
                    showAlert('Gagal', e.response?.data?.message || 'Gagal menghapus kamar.', 'error');
                } finally {
                    mutatingRoomRef.current = false;
                }
            },
            { confirmText: 'Hapus', cancelText: 'Batal' }
        );
    };

    const filteredRooms = rooms.filter((r) => {
        if (filterStatus === 'all') return true;
        return r.status === filterStatus;
    });

    const renderItem = ({ item }) => {
        const st = STATUS_CONFIG[item.status] || STATUS_CONFIG.available;
        const tenantName = item.active_tenant?.name || item.active_tenant?.user?.name;

        return (
            <TouchableOpacity style={styles.card} onPress={() => openDetail(item)} activeOpacity={0.8}>
                <View style={styles.cardLeft}>
                    <View style={styles.roomIcon}>
                        <Ionicons name="bed" size={22} color="#1e3a8a" />
                    </View>
                    <View style={{ marginLeft: 14, flex: 1, paddingRight: 8 }}>
                        <Text style={styles.roomNumber} numberOfLines={1}>Kamar {item.room_number}</Text>
                        <Text style={styles.roomSub} numberOfLines={1}>
                            {TYPE_LABELS[item.type] || item.type} • {formatRupiah(item.price)}
                        </Text>
                        <Text style={[styles.tenantName, { color: tenantName ? '#2563eb' : '#64748b' }]} numberOfLines={1}>
                            {tenantName ? `Penghuni: ${tenantName}` : 'Belum Ada Penghuni'}
                        </Text>
                    </View>
                </View>
                <View style={[styles.badge, { backgroundColor: st.bg }]}>
                    <Text style={[styles.badgeText, { color: st.text }]}>{st.label}</Text>
                </View>
            </TouchableOpacity>
        );
    };

    const renderDetailRow = (label, value) => (
        <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>{label}</Text>
            <Text style={styles.detailValue}>{value || '-'}</Text>
        </View>
    );

    const detailImages = parseRoomImages(selectedRoom?.images);
    const detailFacilities = Array.isArray(selectedRoom?.facilities) ? selectedRoom.facilities : [];

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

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
                    <View style={{ marginLeft: 10, flex: 1, paddingRight: 8 }}>
                        <Text style={styles.headerTitle}>Kelola Kamar</Text>
                        <Text style={styles.headerSub}>Total: {rooms.length} Kamar Unit</Text>
                    </View>
                    <TouchableOpacity onPress={openCreate} style={styles.addBtn} activeOpacity={0.85}>
                        <Ionicons name="add" size={18} color="#ffffff" />
                        <Text style={styles.addBtnText}>Tambah</Text>
                    </TouchableOpacity>
                </View>

                {/* Filter Tabs */}
                <View style={styles.filterRow}>
                    {[
                        { key: 'all', label: 'Semua' },
                        { key: 'available', label: 'Tersedia' },
                        { key: 'occupied', label: 'Terisi' },
                        { key: 'maintenance', label: 'Maintenance' },
                    ].map((tab) => (
                        <TouchableOpacity
                            key={tab.key}
                            style={[
                                styles.filterTab,
                                filterStatus === tab.key && styles.filterTabActive,
                            ]}
                            onPress={() => setFilterStatus(tab.key)}
                        >
                            <Text
                                style={[
                                    styles.filterTabText,
                                    filterStatus === tab.key && styles.filterTabTextActive,
                                ]}
                            >
                                {tab.label}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </LinearGradient>

            {loading ? (
                <LoadingScreen
                    title="Data Kamar"
                    message="Memuat informasi kamar kos..."
                    icon="bed-outline"
                    fullscreen={false}
                />
            ) : (
                <FlatList
                    data={filteredRooms}
                    keyExtractor={(item, idx) => String(item.uuid || item.id || idx)}
                    renderItem={renderItem}
                    contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#2563eb']} />
                    }
                    ListEmptyComponent={
                        fetchError ? (
                            <FetchErrorState
                                title="Gagal Memuat Kamar"
                                message={fetchError}
                                onRetry={() => {
                                    setLoading(true);
                                    fetchData();
                                }}
                                retryAccessibilityLabel="Coba muat ulang data kamar"
                            />
                        ) : (
                            <View style={styles.emptyContainer}>
                                <Ionicons name="bed-outline" size={56} color="#cbd5e1" />
                                <Text style={styles.emptyTitle}>Kamar Tidak Ditemukan</Text>
                                <Text style={styles.emptySubtitle}>Tidak ada kamar dengan status yang dipilih.</Text>
                            </View>
                        )
                    }
                />
            )}

            {/* DETAIL MODAL */}
            <SmoothModal
                visible={detailVisible}
                onClose={() => setDetailVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: insets.bottom + 16, maxHeight: '88%' }}
            >
                <ScrollView showsVerticalScrollIndicator={false}>
                    <View style={styles.detailHeader}>
                        <View style={styles.roomIconBig}>
                            <Ionicons name="business" size={28} color="#1e3a8a" />
                        </View>
                        <Text style={styles.detailTitle}>Kamar {selectedRoom?.room_number}</Text>
                        {selectedRoom?.status ? (
                            <View
                                style={[
                                    styles.badge,
                                    {
                                        backgroundColor:
                                            STATUS_CONFIG[selectedRoom.status]?.bg || '#ecfdf5',
                                        paddingHorizontal: 14,
                                        paddingVertical: 4,
                                    },
                                ]}
                            >
                                <Text
                                    style={{
                                        fontWeight: 'bold',
                                        fontSize: 12,
                                        color: STATUS_CONFIG[selectedRoom.status]?.text || '#10b981',
                                    }}
                                >
                                    {STATUS_CONFIG[selectedRoom.status]?.label ||
                                        selectedRoom.status?.toUpperCase()}
                                </Text>
                            </View>
                        ) : null}
                    </View>

                    {/* Photo Gallery */}
                    {detailImages.length > 0 ? (
                        <View style={{ marginBottom: 14 }}>
                            <Text style={styles.sectionHeading}>Foto Kamar ({detailImages.length})</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                <View style={styles.detailGallery}>
                                    {detailImages.map((imgPath, idx) => (
                                        <View key={`${imgPath}-${idx}`} style={styles.detailThumbWrap}>
                                            <RoomStorageImage
                                                path={imgPath}
                                                style={styles.detailThumbImg}
                                                onPress={(resolvedUri) => setZoomImageUri(resolvedUri)}
                                            />
                                            <View pointerEvents="none" style={styles.detailThumbZoomBadge}>
                                                <Ionicons name="expand" size={12} color="#ffffff" />
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            </ScrollView>
                        </View>
                    ) : null}

                    <View style={styles.detailBody}>
                        {renderDetailRow('Tipe Kamar', TYPE_LABELS[selectedRoom?.type] || selectedRoom?.type)}
                        {renderDetailRow('Harga Sewa', formatRupiah(selectedRoom?.price))}
                        {renderDetailRow('Kapasitas', selectedRoom?.capacity ? `${selectedRoom.capacity} Orang` : '-')}
                        {renderDetailRow('Luas Kamar', selectedRoom?.size ? `${selectedRoom.size} m²` : '-')}
                        {renderDetailRow('Penghuni Saat Ini', selectedRoom?.active_tenant?.name || selectedRoom?.active_tenant?.user?.name || 'Kosong')}
                        {renderDetailRow('Deskripsi', selectedRoom?.description)}
                    </View>

                    {/* Facilities */}
                    <Text style={styles.sectionHeading}>Fasilitas Kamar</Text>
                    {detailFacilities.length > 0 ? (
                        <View style={styles.facilityChipGrid}>
                            {detailFacilities.map((fac) => (
                                <View key={getFacilityKey(fac) || fac.name} style={styles.facilityReadonlyChip}>
                                    <Ionicons name="checkmark-circle" size={15} color="#10b981" />
                                    <Text style={styles.facilityReadonlyText}>{fac.name}</Text>
                                </View>
                            ))}
                        </View>
                    ) : (
                        <Text style={styles.emptyHint}>Belum ada fasilitas kamar yang dipilih.</Text>
                    )}

                    {/* Status Quick Switch */}
                    <Text style={styles.statusSwitchLabel}>Ubah Status Kamar:</Text>
                    <View style={styles.statusSwitchRow}>
                        {[
                            { key: 'available', label: 'Tersedia' },
                            { key: 'occupied', label: 'Terisi' },
                            { key: 'maintenance', label: 'Maintenance' },
                        ].map((st) => (
                            <TouchableOpacity
                                key={st.key}
                                style={[
                                    styles.statusSwitchBtn,
                                    selectedRoom?.status === st.key && styles.statusSwitchBtnActive,
                                ]}
                                onPress={() => handleStatusChange(selectedRoom, st.key)}
                            >
                                <Text
                                    style={[
                                        styles.statusSwitchText,
                                        selectedRoom?.status === st.key && styles.statusSwitchTextActive,
                                    ]}
                                >
                                    {st.label}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </ScrollView>

                <View style={styles.detailActions}>
                    <TouchableOpacity
                        style={[styles.detailBtn, { backgroundColor: '#1e3a8a' }]}
                        onPress={() => openEdit(selectedRoom)}
                    >
                        <Ionicons name="create-outline" size={18} color="white" />
                        <Text style={styles.detailBtnText}>Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.detailBtn, { backgroundColor: '#ef4444' }]}
                        onPress={() => confirmDeleteRoom(selectedRoom)}
                    >
                        <Ionicons name="trash-outline" size={18} color="white" />
                        <Text style={styles.detailBtnText}>Hapus</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        style={[styles.detailBtn, { backgroundColor: '#64748b' }]}
                        onPress={() => setDetailVisible(false)}
                    >
                        <Ionicons name="close" size={18} color="white" />
                        <Text style={styles.detailBtnText}>Tutup</Text>
                    </TouchableOpacity>
                </View>
            </SmoothModal>

            {/* CREATE / EDIT MODAL */}
            <Modal
                visible={formModalVisible}
                animationType="slide"
                onRequestClose={() => !saving && setFormModalVisible(false)}
                statusBarTranslucent
            >
                <View style={[styles.modalFull, { paddingTop: insets.top }]}>
                    <View style={styles.modalFullHeader}>
                        <Text style={styles.modalFullTitle}>
                            {editMode ? `Edit Kamar ${selectedRoom?.room_number}` : 'Tambah Kamar Baru'}
                        </Text>
                        <TouchableOpacity onPress={() => !saving && setFormModalVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                            <Ionicons name="close" size={26} color="#334155" />
                        </TouchableOpacity>
                    </View>

                    <KeyboardAwareView style={{ flex: 1 }}>
                    <ScrollView
                        contentContainerStyle={{ paddingHorizontal: 20, maxWidth: 720, width: '100%', alignSelf: 'center' }}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        <Text style={styles.formLabel}>Nomor Kamar *</Text>
                        <TextInput
                            style={styles.formInput}
                            placeholder="Contoh: A101"
                            placeholderTextColor="#64748b"
                            value={form.room_number}
                            onChangeText={(v) => setForm({ ...form, room_number: v })}
                        />

                        <Text style={styles.formLabel}>Status Kamar *</Text>
                        <View style={styles.typeRow}>
                            {[
                                { key: 'available', label: 'Tersedia' },
                                { key: 'occupied', label: 'Terisi' },
                                { key: 'maintenance', label: 'Maintenance' },
                            ].map((st) => (
                                <TouchableOpacity
                                    key={st.key}
                                    style={[
                                        styles.typeChip,
                                        form.status === st.key && styles.typeChipActive,
                                    ]}
                                    onPress={() => setForm({ ...form, status: st.key })}
                                >
                                    <Text
                                        style={[
                                            styles.typeChipText,
                                            form.status === st.key && styles.typeChipTextActive,
                                        ]}
                                    >
                                        {st.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Text style={styles.formLabel}>Tipe Kamar *</Text>
                        <View style={styles.typeRow}>
                            {[
                                { key: 'singleac', label: 'Single AC' },
                                { key: 'singlenoac', label: 'Single Non-AC' },
                                { key: 'shared', label: 'Campur' },
                            ].map((t) => (
                                <TouchableOpacity
                                    key={t.key}
                                    style={[
                                        styles.typeChip,
                                        form.type === t.key && styles.typeChipActive,
                                    ]}
                                    onPress={() => setForm({ ...form, type: t.key })}
                                >
                                    <Text
                                        style={[
                                            styles.typeChipText,
                                            form.type === t.key && styles.typeChipTextActive,
                                        ]}
                                    >
                                        {t.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Text style={styles.formLabel}>Harga Sewa Per Bulan (Rp) *</Text>
                        <TextInput
                            style={styles.formInput}
                            placeholder="0"
                            placeholderTextColor="#64748b"
                            keyboardType="numeric"
                            value={form.price ? parseInt(form.price, 10).toLocaleString('id-ID') : ''}
                            onChangeText={(v) => {
                                const raw = v.replace(/\D/g, '');
                                setForm({ ...form, price: raw });
                            }}
                        />

                        <View style={{ flexDirection: 'row', gap: 12 }}>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.formLabel}>Kapasitas (Orang) *</Text>
                                <TextInput
                                    style={styles.formInput}
                                    placeholder="1"
                                    placeholderTextColor="#64748b"
                                    keyboardType="numeric"
                                    value={form.capacity}
                                    onChangeText={(v) => setForm({ ...form, capacity: v.replace(/\D/g, '') })}
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <Text style={styles.formLabel}>Luas (m²)</Text>
                                <TextInput
                                    style={styles.formInput}
                                    placeholder="12"
                                    placeholderTextColor="#64748b"
                                    keyboardType="decimal-pad"
                                    value={form.size}
                                    onChangeText={(v) => setForm({ ...form, size: v })}
                                />
                            </View>
                        </View>

                        {/* Facilities */}
                        <Text style={styles.formLabel}>Fasilitas Kamar</Text>
                        {allFacilities.length > 0 ? (
                            <View style={styles.facilityChipGrid}>
                                {allFacilities.map((facility) => {
                                    const key = getFacilityKey(facility);
                                    const active = selectedFacilityIds.includes(key);
                                    return (
                                        <TouchableOpacity
                                            key={key}
                                            style={[
                                                styles.facilityOption,
                                                active && styles.facilityOptionActive,
                                            ]}
                                            onPress={() => toggleFacility(key)}
                                            activeOpacity={0.75}
                                        >
                                            <Ionicons
                                                name={active ? 'checkbox' : 'square-outline'}
                                                size={18}
                                                color={active ? '#2563eb' : '#94a3b8'}
                                            />
                                            <Text
                                                style={[
                                                    styles.facilityOptionText,
                                                    active && styles.facilityOptionTextActive,
                                                ]}
                                            >
                                                {facility.name}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        ) : (
                            <Text style={styles.emptyHint}>Tidak ada master fasilitas kamar tersedia.</Text>
                        )}

                        <Text style={styles.formLabel}>Deskripsi</Text>
                        <TextInput
                            style={[styles.formInput, { minHeight: 84, textAlignVertical: 'top' }]}
                            multiline
                            placeholder="Deskripsi singkat kamar..."
                            placeholderTextColor="#64748b"
                            value={form.description}
                            onChangeText={(v) => setForm({ ...form, description: v })}
                        />

                        {/* Existing Images (Edit mode) */}
                        {editMode && keepImages.length > 0 ? (
                            <View>
                                <View style={styles.photoHeaderRow}>
                                    <Text style={[styles.formLabel, { marginTop: 0, marginBottom: 0 }]}>
                                        Foto Kamar Saat Ini
                                    </Text>
                                    <Text style={styles.photoCountBadge}>
                                        {keepImages.length} tersimpan
                                    </Text>
                                </View>
                                <View style={styles.photoGrid}>
                                    {keepImages.map((imgPath, idx) => (
                                        <View key={`${imgPath}-${idx}`} style={styles.photoCard}>
                                            <RoomStorageImage
                                                path={imgPath}
                                                style={styles.photoImg}
                                            />
                                            <TouchableOpacity
                                                style={styles.photoRemoveBtn}
                                                onPress={() => removeKeepImage(idx)}
                                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                                accessibilityRole="button"
                                                accessibilityLabel="Hapus foto kamar tersimpan"
                                            >
                                                <Ionicons name="close" size={14} color="#ffffff" />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </View>
                            </View>
                        ) : null}

                        {/* Upload New Images */}
                        <View style={styles.photoHeaderRow}>
                            <Text style={[styles.formLabel, { marginTop: 0, marginBottom: 0 }]}>
                                {editMode ? 'Upload Foto Baru (Opsional)' : 'Foto Kamar (Opsional)'}
                            </Text>
                            <Text style={styles.photoCountBadge}>
                                {totalImagesCount}/{MAX_ROOM_IMAGES} foto
                            </Text>
                        </View>

                        {newImages.length > 0 ? (
                            <View style={styles.photoGrid}>
                                {newImages.map((item, idx) => (
                                    <View key={`${item.uri}-${idx}`} style={styles.photoCard}>
                                        <Image
                                            source={{ uri: item.uri }}
                                            style={styles.photoImg}
                                            resizeMode="cover"
                                        />
                                        <View style={styles.photoNewTag}>
                                            <Text style={styles.photoNewTagText}>Baru</Text>
                                        </View>
                                        <TouchableOpacity
                                            style={styles.photoRemoveBtn}
                                            onPress={() => removeNewImage(idx)}
                                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                            accessibilityRole="button"
                                            accessibilityLabel="Hapus foto kamar baru"
                                        >
                                            <Ionicons name="close" size={14} color="#ffffff" />
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </View>
                        ) : null}

                        {remainingImageSlots > 0 ? (
                            <View style={styles.uploadActionsRow}>
                                <TouchableOpacity
                                    style={styles.uploadActionBtn}
                                    onPress={pickRoomImages}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons name="images-outline" size={20} color="#1e3a8a" />
                                    <Text style={styles.uploadActionText}>Pilih Galeri</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.uploadActionBtn}
                                    onPress={takeRoomPhoto}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons name="camera-outline" size={20} color="#1e3a8a" />
                                    <Text style={styles.uploadActionText}>Ambil Kamera</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <Text style={[styles.emptyHint, { marginTop: 6 }]}>
                                Batas maksimal {MAX_ROOM_IMAGES} foto tercapai. Hapus salah satu foto untuk mengganti.
                            </Text>
                        )}

                        {formError ? (
                            <View
                                style={{
                                    marginTop: 16,
                                    padding: 12,
                                    borderRadius: 12,
                                    backgroundColor: '#fef2f2',
                                    borderWidth: 1,
                                    borderColor: '#fecaca',
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    gap: 8,
                                }}
                            >
                                <Ionicons name="alert-circle" size={18} color="#ef4444" />
                                <Text style={{ color: '#b91c1c', fontSize: 13, flex: 1, fontWeight: '600' }}>
                                    {formError}
                                </Text>
                            </View>
                        ) : null}

                        <TouchableOpacity
                            style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
                            onPress={handleSave}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                            ) : null}
                            <Text style={styles.saveBtnText}>
                                {saving
                                    ? 'MENYIMPAN...'
                                    : editMode
                                      ? 'SIMPAN PERUBAHAN'
                                      : 'SIMPAN KAMAR'}
                            </Text>
                        </TouchableOpacity>

                        <View style={{ height: insets.bottom + 40 }} />
                    </ScrollView>
                    </KeyboardAwareView>
                </View>
            </Modal>

            {/* ZOOM IMAGE PREVIEW MODAL */}
            <Modal
                visible={Boolean(zoomImageUri)}
                transparent
                animationType="fade"
                onRequestClose={() => setZoomImageUri(null)}
                statusBarTranslucent
            >
                <View style={styles.zoomOverlay}>
                    <TouchableOpacity
                        style={[styles.zoomCloseBtn, { top: insets.top + 16 }]}
                        onPress={() => setZoomImageUri(null)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        accessibilityRole="button"
                        accessibilityLabel="Tutup tampilan foto"
                    >
                        <Ionicons name="close" size={26} color="#ffffff" />
                    </TouchableOpacity>
                    {zoomImageUri ? (
                        <Image
                            source={{ uri: zoomImageUri }}
                            style={styles.zoomFullImage}
                            resizeMode="contain"
                        />
                    ) : null}
                </View>
            </Modal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                isConfirmation={alertConfig.isConfirmation}
                confirmText={alertConfig.confirmText}
                cancelText={alertConfig.cancelText}
                onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}
