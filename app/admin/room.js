import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import { Separator } from '../../components/ui/separator';
import api, { clearAuthSession } from '../../helpers/api';
import {
    formatRupiah,
    getFallbackStorageUrl,
    getStorageUrl,
} from '../../helpers/formatters';
import { uiColors } from '../../lib/theme';

const MAX_ROOM_IMAGES = 5;

const STATUS_CONFIG = {
    available: { variant: 'softSuccess', label: 'TERSEDIA' },
    occupied: { variant: 'softWarning', label: 'TERISI' },
    maintenance: { variant: 'softDestructive', label: 'MAINTENANCE' },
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

const RoomStorageImage = ({ path, className, onPress }) => {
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
            className={className || 'h-full w-full'}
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
            <TouchableOpacity activeOpacity={0.85} onPress={() => onPress(uri)} className="h-full w-full">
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
    const [saving, setSaving] = useState(false);
    const [filterStatus, setFilterStatus] = useState('all');

    const [detailVisible, setDetailVisible] = useState(false);
    const [formModalVisible, setFormModalVisible] = useState(false);
    const [editMode, setEditMode] = useState(true);
    const [selectedRoom, setSelectedRoom] = useState(null);
    const [zoomImageUri, setZoomImageUri] = useState(null);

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

    const showAlert = (title, message, type = 'success', onConfirm = null, extra = {}) => {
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
    };

    const fetchData = useCallback(async () => {
        try {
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
            showAlert('Error', 'Gagal mengambil data kamar', 'error');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [router]);

    useFocusEffect(
        useCallback(() => {
            fetchData();
        }, [fetchData])
    );

    const onRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    const openDetail = async (room) => {
        setSelectedRoom(room);
        setDetailVisible(true);
        try {
            const roomId = room.uuid || room.id;
            const res = await api.get(`/admin/rooms/${roomId}`);
            if (res.data?.data) {
                setSelectedRoom(res.data.data);
            }
        } catch (e) {
            console.log('Error fetch room detail:', e.response?.data || e.message);
        }
    };

    const openCreate = () => {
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
                showAlert('Berhasil', 'Data kamar berhasil diperbarui.', 'success', fetchData);
            } else {
                await api.post('/admin/rooms', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                setFormModalVisible(false);
                showAlert('Berhasil', 'Kamar baru berhasil ditambahkan.', 'success', fetchData);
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
        try {
            const roomId = room.uuid || room.id;
            await api.put(`/admin/rooms/${roomId}/status`, { status: newStatus });

            showAlert('Berhasil', `Status kamar diubah ke ${STATUS_CONFIG[newStatus]?.label || newStatus}`, 'success', () => {
                fetchData();
                setSelectedRoom((prev) => (prev ? { ...prev, status: newStatus } : prev));
            });
        } catch (e) {
            showAlert('Gagal', e.response?.data?.message || 'Gagal mengubah status kamar.', 'error');
        }
    };

    const confirmDeleteRoom = (room) => {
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
                try {
                    const roomId = room.uuid || room.id;
                    await api.delete(`/admin/rooms/${roomId}`);
                    setDetailVisible(false);
                    showAlert('Berhasil', `Kamar ${room.room_number} berhasil dihapus.`, 'success', fetchData);
                } catch (e) {
                    showAlert('Gagal', e.response?.data?.message || 'Gagal menghapus kamar.', 'error');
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
            <Card className="mb-3" asChild>
                <TouchableOpacity onPress={() => openDetail(item)} activeOpacity={0.8}>
                    <CardContent className="flex-row items-center justify-between p-4 pt-4">
                        <View className="flex-1 flex-row items-center pr-3">
                            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-accent">
                                <Ionicons name="bed" size={22} color={uiColors.navyRoyal} />
                            </View>
                            <View className="ml-3.5 flex-1">
                                <Text className="text-base font-bold text-foreground">
                                    Kamar {item.room_number}
                                </Text>
                                <Text className="mt-0.5 text-xs text-muted-foreground">
                                    {TYPE_LABELS[item.type] || item.type} • {formatRupiah(item.price)}
                                </Text>
                                <Text
                                    className={`mt-1 text-xs font-semibold ${
                                        tenantName ? 'text-primary' : 'text-muted-foreground'
                                    }`}
                                >
                                    {tenantName ? `Penghuni: ${tenantName}` : 'Belum Ada Penghuni'}
                                </Text>
                            </View>
                        </View>
                        <Badge variant={st.variant}>
                            <Text>{st.label}</Text>
                        </Badge>
                    </CardContent>
                </TouchableOpacity>
            </Card>
        );
    };

    const detailImages = parseRoomImages(selectedRoom?.images);
    const detailFacilities = Array.isArray(selectedRoom?.facilities) ? selectedRoom.facilities : [];

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <LinearGradient
                colors={['#0f172a', '#1e293b', '#1e3a8a']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ paddingTop: insets.top + 16 }}
                className="rounded-b-[28px] px-5 pb-5"
            >
                <View className="mb-4 flex-row items-center justify-between">
                    <TouchableOpacity
                        onPress={() => router.back()}
                        className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
                    >
                        <Ionicons name="chevron-back" size={22} color="#ffffff" />
                    </TouchableOpacity>
                    <View className="mx-3 flex-1">
                        <Text className="text-lg font-bold text-white">Kelola Kamar</Text>
                        <Text className="text-xs text-slate-300">Total: {rooms.length} Kamar Unit</Text>
                    </View>
                    <TouchableOpacity
                        onPress={openCreate}
                        activeOpacity={0.85}
                        className="flex-row items-center gap-1 rounded-xl bg-primary px-3.5 py-2"
                    >
                        <Ionicons name="add" size={18} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">Tambah</Text>
                    </TouchableOpacity>
                </View>

                <View className="flex-row gap-2">
                    {[
                        { key: 'all', label: 'Semua' },
                        { key: 'available', label: 'Tersedia' },
                        { key: 'occupied', label: 'Terisi' },
                        { key: 'maintenance', label: 'Maintenance' },
                    ].map((tab) => {
                        const active = filterStatus === tab.key;
                        return (
                            <TouchableOpacity
                                key={tab.key}
                                className={`flex-1 items-center rounded-xl py-2 ${
                                    active ? 'bg-white' : 'bg-white/15'
                                }`}
                                onPress={() => setFilterStatus(tab.key)}
                            >
                                <Text
                                    className={`text-[11px] font-bold ${
                                        active ? 'text-navy' : 'text-white'
                                    }`}
                                    numberOfLines={1}
                                >
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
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
                    keyExtractor={(item) => (item.uuid || item.id || Math.random()).toString()}
                    renderItem={renderItem}
                    contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, flexGrow: 1 }}
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[uiColors.primary]} />
                    }
                    ListEmptyComponent={
                        <View className="flex-1 items-center justify-center py-16">
                            <Ionicons name="bed-outline" size={56} color={uiColors.input} />
                            <Text className="mt-3 text-lg font-bold text-foreground">Kamar Tidak Ditemukan</Text>
                            <Text className="mt-1 text-center text-sm text-muted-foreground">
                                Tidak ada kamar dengan status yang dipilih.
                            </Text>
                        </View>
                    }
                />
            )}

            <SmoothModal
                visible={detailVisible}
                onClose={() => setDetailVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: insets.bottom + 16, maxHeight: '88%' }}
            >
                <ScrollView showsVerticalScrollIndicator={false}>
                    <View className="items-center py-3">
                        <View className="mb-2.5 h-16 w-16 items-center justify-center rounded-2xl bg-accent">
                            <Ionicons name="business" size={28} color={uiColors.navyRoyal} />
                        </View>
                        <Text className="text-xl font-bold text-foreground">Kamar {selectedRoom?.room_number}</Text>
                        {selectedRoom?.status ? (
                            <Badge
                                variant={STATUS_CONFIG[selectedRoom.status]?.variant || 'softSuccess'}
                                className="mt-2 px-3.5 py-1"
                            >
                                <Text>
                                    {STATUS_CONFIG[selectedRoom.status]?.label ||
                                        selectedRoom.status?.toUpperCase()}
                                </Text>
                            </Badge>
                        ) : null}
                    </View>

                    {detailImages.length > 0 ? (
                        <View className="mb-4">
                            <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                Foto Kamar ({detailImages.length})
                            </Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                                <View className="flex-row gap-2.5">
                                    {detailImages.map((imgPath, idx) => (
                                        <View key={`${imgPath}-${idx}`} className="relative h-28 w-36 overflow-hidden rounded-2xl border border-border bg-secondary">
                                            <RoomStorageImage
                                                path={imgPath}
                                                onPress={(resolvedUri) => setZoomImageUri(resolvedUri)}
                                            />
                                            <View pointerEvents="none" className="absolute bottom-2 right-2 rounded-md bg-slate-900/65 p-1">
                                                <Ionicons name="expand" size={12} color="#ffffff" />
                                            </View>
                                        </View>
                                    ))}
                                </View>
                            </ScrollView>
                        </View>
                    ) : null}

                    <View className="mb-4 rounded-2xl border border-border bg-secondary/40 p-4">
                        <DetailRow label="Tipe Kamar" value={TYPE_LABELS[selectedRoom?.type] || selectedRoom?.type} />
                        <DetailRow label="Harga Sewa" value={formatRupiah(selectedRoom?.price)} />
                        <DetailRow label="Kapasitas" value={selectedRoom?.capacity ? `${selectedRoom.capacity} Orang` : '-'} />
                        <DetailRow label="Luas Kamar" value={selectedRoom?.size ? `${selectedRoom.size} m²` : '-'} />
                        <DetailRow label="Penghuni Saat Ini" value={selectedRoom?.active_tenant?.name || selectedRoom?.active_tenant?.user?.name || 'Kosong'} />
                        <DetailRow label="Deskripsi" value={selectedRoom?.description} isLast />
                    </View>

                    <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Fasilitas Kamar
                    </Text>
                    {detailFacilities.length > 0 ? (
                        <View className="mb-4 flex-row flex-wrap gap-2">
                            {detailFacilities.map((fac) => (
                                <Badge key={getFacilityKey(fac) || fac.name} variant="softSuccess" className="gap-1.5">
                                    <Ionicons name="checkmark-circle" size={14} color={uiColors.success} />
                                    <Text>{fac.name}</Text>
                                </Badge>
                            ))}
                        </View>
                    ) : (
                        <Text className="mb-4 text-xs text-muted-foreground">
                            Belum ada fasilitas kamar yang dipilih.
                        </Text>
                    )}

                    <Separator className="mb-3" />

                    <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        Ubah Status Kamar:
                    </Text>
                    <View className="mb-4 flex-row gap-2">
                        {[
                            { key: 'available', label: 'Tersedia' },
                            { key: 'occupied', label: 'Terisi' },
                            { key: 'maintenance', label: 'Maintenance' },
                        ].map((st) => {
                            const active = selectedRoom?.status === st.key;
                            return (
                                <TouchableOpacity
                                    key={st.key}
                                    className={`flex-1 items-center rounded-xl border py-2.5 ${
                                        active ? 'border-primary bg-primary' : 'border-border bg-secondary'
                                    }`}
                                    onPress={() => handleStatusChange(selectedRoom, st.key)}
                                >
                                    <Text className={`text-xs font-bold ${active ? 'text-white' : 'text-secondary-foreground'}`}>
                                        {st.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </ScrollView>

                <View className="mt-2 flex-row gap-2">
                    <Button variant="navy" className="flex-1 gap-1.5" onPress={() => openEdit(selectedRoom)}>
                        <Ionicons name="create-outline" size={17} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">Edit</Text>
                    </Button>

                    <Button variant="destructive" className="flex-1 gap-1.5" onPress={() => confirmDeleteRoom(selectedRoom)}>
                        <Ionicons name="trash-outline" size={17} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">Hapus</Text>
                    </Button>

                    <Button variant="secondary" className="flex-1 gap-1" onPress={() => setDetailVisible(false)}>
                        <Ionicons name="close" size={17} color={uiColors.secondaryForeground} />
                        <Text className="text-xs font-bold text-secondary-foreground">Tutup</Text>
                    </Button>
                </View>
            </SmoothModal>

            <Modal
                visible={formModalVisible}
                animationType="slide"
                onRequestClose={() => !saving && setFormModalVisible(false)}
                statusBarTranslucent
            >
                <View style={{ paddingTop: insets.top }} className="flex-1 bg-background">
                    <View className="flex-row items-center justify-between border-b border-border bg-card px-5 py-4">
                        <Text className="text-lg font-bold text-foreground">
                            {editMode ? `Edit Kamar ${selectedRoom?.room_number}` : 'Tambah Kamar Baru'}
                        </Text>
                        <TouchableOpacity onPress={() => !saving && setFormModalVisible(false)}>
                            <Ionicons name="close" size={26} color={uiColors.secondaryForeground} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Nomor Kamar *
                        </Label>
                        <Input
                            className="mb-4"
                            placeholder="Contoh: A101"
                            value={form.room_number}
                            onChangeText={(v) => setForm({ ...form, room_number: v })}
                        />

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Status Kamar *
                        </Label>
                        <View className="mb-4 flex-row gap-2">
                            {[
                                { key: 'available', label: 'Tersedia' },
                                { key: 'occupied', label: 'Terisi' },
                                { key: 'maintenance', label: 'Maintenance' },
                            ].map((st) => (
                                <TouchableOpacity
                                    key={st.key}
                                    className={`flex-1 items-center rounded-xl border py-2.5 ${
                                        form.status === st.key ? 'border-primary bg-primary' : 'border-border bg-card'
                                    }`}
                                    onPress={() => setForm({ ...form, status: st.key })}
                                >
                                    <Text className={`text-xs font-bold ${form.status === st.key ? 'text-white' : 'text-secondary-foreground'}`}>
                                        {st.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Tipe Kamar *
                        </Label>
                        <View className="mb-4 flex-row gap-2">
                            {[
                                { key: 'singleac', label: 'Single AC' },
                                { key: 'singlenoac', label: 'Single Non-AC' },
                                { key: 'shared', label: 'Campur' },
                            ].map((t) => (
                                <TouchableOpacity
                                    key={t.key}
                                    className={`flex-1 items-center rounded-xl border py-2.5 ${
                                        form.type === t.key ? 'border-primary bg-primary' : 'border-border bg-card'
                                    }`}
                                    onPress={() => setForm({ ...form, type: t.key })}
                                >
                                    <Text className={`text-xs font-bold ${form.type === t.key ? 'text-white' : 'text-secondary-foreground'}`}>
                                        {t.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Harga Sewa Per Bulan (Rp) *
                        </Label>
                        <Input
                            className="mb-4"
                            placeholder="0"
                            keyboardType="numeric"
                            value={form.price ? parseInt(form.price, 10).toLocaleString('id-ID') : ''}
                            onChangeText={(v) => {
                                const raw = v.replace(/\D/g, '');
                                setForm({ ...form, price: raw });
                            }}
                        />

                        <View className="mb-4 flex-row gap-3">
                            <View className="flex-1">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    Kapasitas (Orang) *
                                </Label>
                                <Input
                                    placeholder="1"
                                    keyboardType="numeric"
                                    value={form.capacity}
                                    onChangeText={(v) => setForm({ ...form, capacity: v.replace(/\D/g, '') })}
                                />
                            </View>
                            <View className="flex-1">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    Luas (m²)
                                </Label>
                                <Input
                                    placeholder="12"
                                    keyboardType="decimal-pad"
                                    value={form.size}
                                    onChangeText={(v) => setForm({ ...form, size: v })}
                                />
                            </View>
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Fasilitas Kamar
                        </Label>
                        {allFacilities.length > 0 ? (
                            <View className="mb-4 flex-row flex-wrap gap-2">
                                {allFacilities.map((facility) => {
                                    const key = getFacilityKey(facility);
                                    const active = selectedFacilityIds.includes(key);
                                    return (
                                        <TouchableOpacity
                                            key={key}
                                            className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-2 ${
                                                active ? 'border-primary bg-accent' : 'border-border bg-card'
                                            }`}
                                            onPress={() => toggleFacility(key)}
                                            activeOpacity={0.75}
                                        >
                                            <Ionicons
                                                name={active ? 'checkbox' : 'square-outline'}
                                                size={18}
                                                color={active ? uiColors.primary : uiColors.subtleForeground}
                                            />
                                            <Text className={`text-xs font-semibold ${active ? 'text-primary' : 'text-secondary-foreground'}`}>
                                                {facility.name}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        ) : (
                            <Text className="mb-4 text-xs text-muted-foreground">
                                Tidak ada master fasilitas kamar tersedia.
                            </Text>
                        )}

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Deskripsi
                        </Label>
                        <Input
                            className="mb-4 h-24 py-3"
                            multiline
                            textAlignVertical="top"
                            placeholder="Deskripsi singkat kamar..."
                            value={form.description}
                            onChangeText={(v) => setForm({ ...form, description: v })}
                        />

                        {editMode && keepImages.length > 0 ? (
                            <View className="mb-4">
                                <View className="mb-2 flex-row items-center justify-between">
                                    <Text className="text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                        Foto Kamar Saat Ini
                                    </Text>
                                    <Badge variant="muted">
                                        <Text>{keepImages.length} tersimpan</Text>
                                    </Badge>
                                </View>
                                <View className="flex-row flex-wrap gap-2.5">
                                    {keepImages.map((imgPath, idx) => (
                                        <View key={`${imgPath}-${idx}`} className="relative h-24 w-24 overflow-hidden rounded-2xl border border-border">
                                            <RoomStorageImage path={imgPath} />
                                            <TouchableOpacity
                                                className="absolute right-1.5 top-1.5 h-6 w-6 items-center justify-center rounded-full bg-destructive"
                                                onPress={() => removeKeepImage(idx)}
                                            >
                                                <Ionicons name="close" size={14} color="#ffffff" />
                                            </TouchableOpacity>
                                        </View>
                                    ))}
                                </View>
                            </View>
                        ) : null}

                        <View className="mb-2 flex-row items-center justify-between">
                            <Text className="text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                {editMode ? 'Upload Foto Baru (Opsional)' : 'Foto Kamar (Opsional)'}
                            </Text>
                            <Badge variant="softPrimary">
                                <Text>{totalImagesCount}/{MAX_ROOM_IMAGES} foto</Text>
                            </Badge>
                        </View>

                        {newImages.length > 0 ? (
                            <View className="mb-3 flex-row flex-wrap gap-2.5">
                                {newImages.map((item, idx) => (
                                    <View key={`${item.uri}-${idx}`} className="relative h-24 w-24 overflow-hidden rounded-2xl border border-border">
                                        <Image source={{ uri: item.uri }} className="h-full w-full" resizeMode="cover" />
                                        <View className="absolute bottom-1 left-1 rounded bg-primary px-1.5 py-0.5">
                                            <Text className="text-[9px] font-bold text-white">Baru</Text>
                                        </View>
                                        <TouchableOpacity
                                            className="absolute right-1.5 top-1.5 h-6 w-6 items-center justify-center rounded-full bg-destructive"
                                            onPress={() => removeNewImage(idx)}
                                        >
                                            <Ionicons name="close" size={14} color="#ffffff" />
                                        </TouchableOpacity>
                                    </View>
                                ))}
                            </View>
                        ) : null}

                        {remainingImageSlots > 0 ? (
                            <View className="mb-4 flex-row gap-2.5">
                                <TouchableOpacity
                                    className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-accent py-3"
                                    onPress={pickRoomImages}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons name="images-outline" size={20} color={uiColors.navyRoyal} />
                                    <Text className="text-xs font-bold text-navy-royal">Pilih Galeri</Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-primary/50 bg-accent py-3"
                                    onPress={takeRoomPhoto}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons name="camera-outline" size={20} color={uiColors.navyRoyal} />
                                    <Text className="text-xs font-bold text-navy-royal">Ambil Kamera</Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <Text className="mb-4 mt-1 text-xs text-muted-foreground">
                                Batas maksimal {MAX_ROOM_IMAGES} foto tercapai. Hapus salah satu foto untuk mengganti.
                            </Text>
                        )}

                        {formError ? (
                            <View className="mb-4 flex-row items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
                                <Ionicons name="alert-circle" size={18} color={uiColors.destructive} />
                                <Text className="flex-1 text-xs font-semibold text-red-700">{formError}</Text>
                            </View>
                        ) : null}

                        <Button variant="navy" className="h-14 gap-2 rounded-2xl" onPress={handleSave} disabled={saving}>
                            {saving ? <ActivityIndicator size="small" color="#ffffff" /> : null}
                            <Text className="text-sm font-bold text-white">
                                {saving
                                    ? 'MENYIMPAN...'
                                    : editMode
                                      ? 'SIMPAN PERUBAHAN'
                                      : 'SIMPAN KAMAR'}
                            </Text>
                        </Button>
                    </ScrollView>
                </View>
            </Modal>

            <Modal
                visible={Boolean(zoomImageUri)}
                transparent
                animationType="fade"
                onRequestClose={() => setZoomImageUri(null)}
                statusBarTranslucent
            >
                <View className="flex-1 items-center justify-center bg-black/95 p-4">
                    <TouchableWithoutFeedback onPress={() => setZoomImageUri(null)}>
                        <View className="absolute inset-0" />
                    </TouchableWithoutFeedback>
                    <TouchableOpacity
                        style={{ top: insets.top + 16 }}
                        className="absolute right-5 z-10 rounded-full bg-white/15 p-2"
                        onPress={() => setZoomImageUri(null)}
                    >
                        <Ionicons name="close" size={26} color="#ffffff" />
                    </TouchableOpacity>
                    {zoomImageUri ? (
                        <Image source={{ uri: zoomImageUri }} className="h-[80%] w-full" resizeMode="contain" />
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

const DetailRow = ({ label, value, isLast = false }) => (
    <View className={`flex-row items-start justify-between gap-4 ${isLast ? '' : 'mb-2.5'}`}>
        <Text className="text-xs font-medium text-muted-foreground">{label}</Text>
        <Text className="flex-1 text-right text-xs font-semibold text-foreground">{value || '-'}</Text>
    </View>
);
