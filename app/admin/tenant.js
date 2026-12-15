import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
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
import api, { BASE_URL, clearAuthSession, getCleanToken } from '../../helpers/api';
import { formatDate, formatRupiah } from '../../helpers/formatters';
import { uiColors } from '../../lib/theme';

export default function ManageTenant() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'success',
        onConfirm: () => {},
    });

    const [tenants, setTenants] = useState([]);
    const [rooms, setRooms] = useState([]);
    const [allRooms, setAllRooms] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const [photo, setPhoto] = useState(null);
    const [currentPhotoUrl, setCurrentPhotoUrl] = useState(null);
    const [fullPhotoUrl, setFullPhotoUrl] = useState(null);
    const [authToken, setAuthToken] = useState('');

    const [modalVisible, setModalVisible] = useState(false);
    const [roomModalVisible, setRoomModalVisible] = useState(false);
    const [detailVisible, setDetailVisible] = useState(false);
    const [selectedTenant, setSelectedTenant] = useState(null);
    const [editMode, setEditMode] = useState(false);

    const [paymentModalVisible, setPaymentModalVisible] = useState(false);
    const [paymentHistory, setPaymentHistory] = useState([]);
    const [paymentLoading, setPaymentLoading] = useState(false);

    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [successTenantData, setSuccessTenantData] = useState(null);

    const [form, setForm] = useState({
        name: '',
        email: '',
        password: 'password123',
        room_id: '',
        phone: '',
        id_card: '',
        address: '',
        entry_date: new Date().toISOString().split('T')[0],
        exit_date: '',
        status: 'active',
        emergency_contact_name: '',
        emergency_contact_phone: '',
    });

    const showAlert = (title, message, type = 'success', onConfirm = null) => {
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
            onConfirm: () => {
                setAlertConfig((p) => ({ ...p, visible: false }));
                if (onConfirm) onConfirm();
            },
        });
    };

    const fetchData = useCallback(async () => {
        try {
            setLoading(true);
            const [resTenants, resRooms, resAllRooms] = await Promise.all([
                api.get('/admin/tenants'),
                api.get('/admin/rooms/available'),
                api.get('/admin/rooms').catch(() => null),
            ]);

            setTenants(resTenants.data?.data || resTenants.data || []);
            setRooms(resRooms.data?.data || resRooms.data || []);
            if (resAllRooms) setAllRooms(resAllRooms.data?.data || resAllRooms.data || []);
        } catch (error) {
            console.log('Error fetch tenants:', error);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            showAlert('Error', 'Gagal mengambil data dari server', 'error');
        } finally {
            setLoading(false);
        }
    }, [router]);

    useEffect(() => {
        getCleanToken().then((t) => {
            if (t) setAuthToken(t);
        });
    }, []);

    useFocusEffect(
        useCallback(() => {
            fetchData();
        }, [fetchData])
    );

    const getPhotoUri = (tenant) => {
        if (!tenant || !tenant.photo) return null;
        const base = `${BASE_URL}/api/admin/tenants/${tenant.uuid || tenant.id}/photo`;
        return authToken ? `${base}?token=${authToken}` : base;
    };

    const pickImageFromGallery = async () => {
        try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
                return showAlert('Izin Galeri', 'Aplikasi memerlukan izin untuk mengakses galeri foto KTP.', 'warning');
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                quality: 0.7,
            });

            if (!result.canceled && result.assets?.[0]?.uri) {
                setPhoto(result.assets[0].uri);
            }
        } catch (e) {
            console.log('Error pick gallery:', e);
            showAlert('Error', 'Gagal memilih foto dari galeri.', 'error');
        }
    };

    const takePhotoWithCamera = async () => {
        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
                return showAlert('Izin Kamera', 'Aplikasi memerlukan izin untuk mengambil foto KTP via kamera.', 'warning');
            }

            const result = await ImagePicker.launchCameraAsync({
                allowsEditing: true,
                quality: 0.7,
            });

            if (!result.canceled && result.assets?.[0]?.uri) {
                setPhoto(result.assets[0].uri);
            }
        } catch (e) {
            console.log('Error take camera photo:', e);
            showAlert('Error', 'Gagal mengambil foto dari kamera.', 'error');
        }
    };

    const resetForm = () => {
        setForm({
            name: '',
            email: '',
            password: 'password123',
            room_id: '',
            phone: '',
            id_card: '',
            address: '',
            entry_date: new Date().toISOString().split('T')[0],
            exit_date: '',
            status: 'active',
            emergency_contact_name: '',
            emergency_contact_phone: '',
        });
        setPhoto(null);
        setCurrentPhotoUrl(null);
    };

    const openAddModal = () => {
        setEditMode(false);
        resetForm();
        setModalVisible(true);
    };

    const openEditModal = (tenant) => {
        setEditMode(true);
        setForm({
            name: tenant.name || tenant.user?.name || '',
            email: tenant.email || tenant.user?.email || '',
            password: '',
            room_id: tenant.room?.uuid || tenant.room_id || '',
            phone: tenant.phone || '',
            id_card: tenant.id_card || '',
            address: tenant.address || '',
            entry_date: tenant.entry_date ? tenant.entry_date.split('T')[0] : new Date().toISOString().split('T')[0],
            exit_date: tenant.exit_date ? tenant.exit_date.split('T')[0] : '',
            status: tenant.status || 'active',
            emergency_contact_name: tenant.emergency_contact_name || '',
            emergency_contact_phone: tenant.emergency_contact_phone || '',
        });
        setPhoto(null);
        setCurrentPhotoUrl(tenant.photo ? getPhotoUri(tenant) : null);
        setDetailVisible(false);
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (!form.room_id) return showAlert('Data Belum Lengkap', 'Silakan pilih kamar terlebih dahulu.', 'warning');
        if (!form.name.trim()) return showAlert('Data Belum Lengkap', 'Nama lengkap wajib diisi.', 'warning');
        if (!form.email.trim() || !form.email.includes('@')) {
            return showAlert('Email Tidak Valid', 'Masukkan format email yang benar.', 'warning');
        }
        if (!form.phone.trim()) return showAlert('Data Belum Lengkap', 'Nomor telepon wajib diisi.', 'warning');
        if (!form.id_card.trim()) return showAlert('Data Belum Lengkap', 'Nomor KTP wajib diisi.', 'warning');

        try {
            setLoading(true);

            const formData = new FormData();
            formData.append('room_id', form.room_id);
            formData.append('name', form.name);
            formData.append('email', form.email);
            formData.append('phone', form.phone);
            formData.append('id_card', form.id_card);
            formData.append('address', form.address || '');
            if (form.entry_date) formData.append('entry_date', form.entry_date);
            if (form.emergency_contact_name) formData.append('emergency_contact_name', form.emergency_contact_name);
            if (form.emergency_contact_phone) formData.append('emergency_contact_phone', form.emergency_contact_phone);

            if (photo) {
                const filename = `ktp_${Date.now()}.jpg`;
                if (Platform.OS === 'web') {
                    const response = await fetch(photo);
                    const blob = await response.blob();
                    formData.append('photo', blob, filename);
                } else {
                    formData.append('photo', {
                        uri: photo,
                        name: filename,
                        type: 'image/jpeg',
                    });
                }
            }

            if (editMode) {
                const tenantId = selectedTenant?.uuid || selectedTenant?.id;
                formData.append('status', form.status);
                if (form.status === 'inactive') {
                    formData.append('exit_date', form.exit_date || new Date().toISOString().split('T')[0]);
                }
                if (form.password) {
                    formData.append('password', form.password);
                }

                await api.post(`/admin/tenants/update/${tenantId}`, formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                showAlert('Berhasil', 'Data penghuni berhasil diperbarui.', 'success');
                setModalVisible(false);
                resetForm();
                fetchData();
            } else {
                formData.append('password', form.password || 'password123');
                formData.append('status', 'active');

                const res = await api.post('/admin/tenants/store', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                const created = res.data?.data;
                const roomObj = rooms.find((r) => (r.uuid || r.id) === form.room_id) || allRooms.find((r) => (r.uuid || r.id) === form.room_id);
                const roomNumber = created?.room?.room_number || roomObj?.room_number || '-';

                setSuccessTenantData({
                    name: created?.name || form.name,
                    roomNumber,
                    phone: created?.phone || form.phone,
                    email: created?.email || form.email,
                    waUrl: res.data?.wa_url,
                    messageText: res.data?.message_text,
                });

                setModalVisible(false);
                resetForm();
                fetchData();
                setShowSuccessModal(true);
            }
        } catch (e) {
            console.log('Error save tenant:', e.response?.data || e.message);
            const serverMessage = e.response?.data?.message || 'Gagal menyimpan data tenant.';
            showAlert('Gagal Simpan', serverMessage, 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = (tenant) => {
        const tenantName = tenant.name || tenant.user?.name || 'Penghuni';
        setAlertConfig({
            visible: true,
            title: 'Hapus Penghuni',
            message: `Apakah Anda yakin ingin menghapus data penghuni *${tenantName}*? Akun dan data terkait akan dinonaktifkan.`,
            type: 'confirmation',
            onConfirm: async () => {
                setAlertConfig((p) => ({ ...p, visible: false }));
                try {
                    const tenantId = tenant.uuid || tenant.id;
                    await api.post(`/admin/tenants/delete/${tenantId}`);
                    setDetailVisible(false);
                    setSelectedTenant(null);
                    showAlert('Berhasil', 'Data penghuni berhasil dihapus.', 'success', fetchData);
                } catch (e) {
                    showAlert('Gagal', e.response?.data?.message || 'Gagal menghapus data.', 'error');
                }
            },
        });
    };

    const fetchPayments = async (tenant) => {
        if (!tenant) return;
        setDetailVisible(false);
        setPaymentLoading(true);
        setPaymentModalVisible(true);
        try {
            const tenantId = tenant.uuid || tenant.id;
            const res = await api.get(`/admin/tenants/${tenantId}/payments`);
            setPaymentHistory(res.data?.data || []);
        } catch (e) {
            console.log('Error fetch payments:', e);
            setPaymentHistory([]);
        } finally {
            setPaymentLoading(false);
        }
    };

    const roomList = editMode ? (allRooms.length ? allRooms : rooms) : rooms;

    const calculateStayDuration = (entryDate, exitDate, status) => {
        if (!entryDate) return '-';
        try {
            const start = new Date(entryDate);
            const end = status === 'inactive' && exitDate ? new Date(exitDate) : new Date();
            if (isNaN(start.getTime()) || isNaN(end.getTime())) return '-';

            let months = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
            let days = end.getDate() - start.getDate();
            if (days < 0) {
                months -= 1;
                const prevMonth = new Date(end.getFullYear(), end.getMonth(), 0);
                days += prevMonth.getDate();
            }
            const years = Math.floor(months / 12);
            months = months % 12;

            const parts = [];
            if (years > 0) parts.push(`${years} Tahun`);
            if (months > 0) parts.push(`${months} Bulan`);
            if (days > 0 || parts.length === 0) parts.push(`${Math.max(0, days)} Hari`);
            return parts.join(' ');
        } catch {
            return '-';
        }
    };

    const activeCount = tenants.filter((t) => t.status === 'active').length;
    const inactiveCount = tenants.filter((t) => t.status === 'inactive').length;

    const filteredTenants = tenants.filter((item) => {
        const name = (item.name || item.user?.name || '').toLowerCase();
        const room = (item.room?.room_number || '').toLowerCase();
        const phone = (item.phone || '').toLowerCase();
        const email = (item.email || item.user?.email || '').toLowerCase();
        const q = searchQuery.toLowerCase();
        const matchesQuery = name.includes(q) || room.includes(q) || phone.includes(q) || email.includes(q);
        const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
        return matchesQuery && matchesStatus;
    });

    const renderTenantItem = ({ item }) => {
        const name = item.name || item.user?.name || 'Tanpa Nama';
        const isActive = item.status === 'active';

        return (
            <Card className="mb-3" asChild>
                <TouchableOpacity
                    onPress={() => {
                        setSelectedTenant(item);
                        setDetailVisible(true);
                    }}
                    activeOpacity={0.8}
                >
                    <CardContent className="flex-row items-center justify-between p-4 pt-4">
                        <View className="flex-1 flex-row items-center pr-2">
                            <View className="h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-accent">
                                {item.photo ? (
                                    <Image
                                        source={{
                                            uri: getPhotoUri(item),
                                            headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                                        }}
                                        style={{ width: '100%', height: '100%' }}
                                        contentFit="cover"
                                    />
                                ) : (
                                    <Text className="text-lg font-extrabold text-navy-royal">
                                        {name.charAt(0).toUpperCase()}
                                    </Text>
                                )}
                            </View>
                            <View className="ml-3.5 flex-1">
                                <Text className="text-base font-bold text-foreground" numberOfLines={1}>
                                    {name}
                                </Text>

                                <View className="mt-1 flex-row flex-wrap items-center gap-2">
                                    {item.room?.room_number ? (
                                        <Badge variant="softPrimary" className="px-2 py-0.5">
                                            <Text className="text-[10px]">Kamar {item.room.room_number}</Text>
                                        </Badge>
                                    ) : null}
                                    <View className="flex-row items-center gap-1">
                                        <Ionicons name="call-outline" size={12} color={uiColors.mutedForeground} />
                                        <Text className="text-[11px] text-muted-foreground">{item.phone || '-'}</Text>
                                    </View>
                                </View>

                                <View className="mt-1 flex-row flex-wrap items-center gap-2">
                                    {item.email ? (
                                        <View className="flex-row items-center gap-1">
                                            <Ionicons name="mail-outline" size={11} color={uiColors.subtleForeground} />
                                            <Text className="text-[11px] text-muted-foreground" numberOfLines={1}>
                                                {item.email}
                                            </Text>
                                        </View>
                                    ) : null}
                                    {item.entry_date ? (
                                        <View className="flex-row items-center gap-1">
                                            <Ionicons name="calendar-outline" size={11} color={uiColors.subtleForeground} />
                                            <Text className="text-[11px] text-muted-foreground">
                                                Masuk {formatDate(item.entry_date)}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            </View>
                        </View>
                        <Badge variant={isActive ? 'softSuccess' : 'softDestructive'}>
                            <Text>{isActive ? 'AKTIF' : 'NONAKTIF'}</Text>
                        </Badge>
                    </CardContent>
                </TouchableOpacity>
            </Card>
        );
    };

    const renderDetailRow = (label, value, isPhone = false) => (
        <View className="mb-2.5 flex-row items-start justify-between gap-4">
            <Text className="text-xs font-medium text-muted-foreground">{label}</Text>
            {isPhone && value ? (
                <TouchableOpacity
                    onPress={() => {
                        const cleanPhone = value.replace(/\D/g, '');
                        const waPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;
                        Linking.openURL(`https://wa.me/${waPhone}`).catch(() => {});
                    }}
                    className="flex-row items-center gap-1.5"
                >
                    <Ionicons name="logo-whatsapp" size={15} color={uiColors.success} />
                    <Text className="text-xs font-bold text-success">{value}</Text>
                </TouchableOpacity>
            ) : (
                <Text className="flex-1 text-right text-xs font-semibold text-foreground">{value || '-'}</Text>
            )}
        </View>
    );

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
                    <View className="flex-1 flex-row items-center">
                        <TouchableOpacity
                            onPress={() => router.back()}
                            className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
                        >
                            <Ionicons name="chevron-back" size={22} color="#ffffff" />
                        </TouchableOpacity>
                        <View className="ml-3">
                            <Text className="text-lg font-bold text-white">Kelola Penghuni</Text>
                            <Text className="text-xs text-slate-300">Total: {tenants.length} Orang</Text>
                        </View>
                    </View>

                    <TouchableOpacity
                        onPress={openAddModal}
                        activeOpacity={0.8}
                        className="flex-row items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2"
                    >
                        <Ionicons name="person-add" size={16} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">Tambah</Text>
                    </TouchableOpacity>
                </View>

                <View className="flex-row items-center rounded-2xl border border-white/15 bg-white/10 px-3.5">
                    <Ionicons name="search" size={18} color="#94a3b8" />
                    <TextInput
                        className="ml-2.5 h-11 flex-1 text-sm text-white"
                        placeholder="Cari penghuni atau nomor kamar..."
                        placeholderTextColor="#94a3b8"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                    {searchQuery ? (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Ionicons name="close-circle" size={18} color="#94a3b8" />
                        </TouchableOpacity>
                    ) : null}
                </View>
            </LinearGradient>

            <View className="flex-row gap-2 px-5 pt-4">
                {[
                    { key: 'all', label: `Semua (${tenants.length})` },
                    { key: 'active', label: `Aktif (${activeCount})` },
                    { key: 'inactive', label: `Tidak Aktif (${inactiveCount})` },
                ].map((tab) => {
                    const active = statusFilter === tab.key;
                    return (
                        <TouchableOpacity
                            key={tab.key}
                            className={`flex-1 items-center rounded-xl border py-2 ${
                                active ? 'border-primary bg-primary' : 'border-border bg-card'
                            }`}
                            onPress={() => setStatusFilter(tab.key)}
                            activeOpacity={0.7}
                        >
                            <Text
                                className={`text-[11px] font-bold ${
                                    active ? 'text-white' : 'text-secondary-foreground'
                                }`}
                                numberOfLines={1}
                            >
                                {tab.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>

            {loading ? (
                <LoadingScreen
                    title="Data Penghuni"
                    message="Menyiapkan daftar penghuni..."
                    icon="people-outline"
                    fullscreen={false}
                />
            ) : (
                <FlatList
                    data={filteredTenants}
                    keyExtractor={(item) => (item.uuid || item.id || Math.random()).toString()}
                    renderItem={renderTenantItem}
                    contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, flexGrow: 1 }}
                    showsVerticalScrollIndicator={false}
                    refreshing={loading}
                    onRefresh={fetchData}
                    ListEmptyComponent={
                        <View className="flex-1 items-center justify-center py-16">
                            <Ionicons name="people-outline" size={56} color={uiColors.input} />
                            <Text className="mt-3 text-lg font-bold text-foreground">Penghuni Tidak Ditemukan</Text>
                            <Text className="mt-1 text-center text-sm text-muted-foreground">
                                {searchQuery ? 'Coba cari dengan kata kunci lain.' : 'Belum ada penghuni terdaftar.'}
                            </Text>
                        </View>
                    }
                />
            )}

            <SmoothModal
                visible={detailVisible}
                onClose={() => setDetailVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: insets.bottom + 16, maxHeight: '85%' }}
            >
                <ScrollView showsVerticalScrollIndicator={false}>
                    <View className="items-center py-3">
                        {selectedTenant?.photo ? (
                            <TouchableOpacity
                                className="mb-3 h-20 w-20 overflow-hidden rounded-full border-2 border-primary/20 bg-accent"
                                activeOpacity={0.85}
                                onPress={() => setFullPhotoUrl(getPhotoUri(selectedTenant))}
                            >
                                <Image
                                    source={{
                                        uri: getPhotoUri(selectedTenant),
                                        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                                    }}
                                    style={{ width: '100%', height: '100%' }}
                                    contentFit="cover"
                                />
                            </TouchableOpacity>
                        ) : (
                            <View className="mb-3 h-20 w-20 items-center justify-center rounded-full bg-accent">
                                <Text className="text-3xl font-extrabold text-navy-royal">
                                    {(selectedTenant?.name || selectedTenant?.user?.name || 'U')
                                        .charAt(0)
                                        .toUpperCase()}
                                </Text>
                            </View>
                        )}
                        <Text className="text-xl font-bold text-foreground">
                            {selectedTenant?.name || selectedTenant?.user?.name}
                        </Text>
                        {selectedTenant?.email ? (
                            <Text className="mt-0.5 text-xs text-muted-foreground">{selectedTenant.email}</Text>
                        ) : null}
                        <Badge
                            variant={selectedTenant?.status === 'active' ? 'softSuccess' : 'softDestructive'}
                            className="mt-2 px-3.5 py-1"
                        >
                            <Text>{selectedTenant?.status === 'active' ? 'AKTIF' : 'NONAKTIF'}</Text>
                        </Badge>
                    </View>

                    <View className="mt-2">
                        <View className="mb-3 flex-row items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5">
                            <Ionicons name="person-outline" size={14} color={uiColors.secondaryForeground} />
                            <Text className="text-xs font-bold text-secondary-foreground">Informasi Pribadi</Text>
                        </View>

                        {renderDetailRow('No. Telepon / WA', selectedTenant?.phone, true)}
                        {renderDetailRow('No. KTP/ID', selectedTenant?.id_card)}

                        <View className="my-2.5">
                            <Text className="mb-2 text-xs font-medium text-muted-foreground">Foto Identitas KTP</Text>
                            {selectedTenant?.photo ? (
                                <TouchableOpacity
                                    className="relative h-44 overflow-hidden rounded-2xl border border-border bg-secondary"
                                    activeOpacity={0.85}
                                    onPress={() => setFullPhotoUrl(getPhotoUri(selectedTenant))}
                                >
                                    <Image
                                        source={{
                                            uri: getPhotoUri(selectedTenant),
                                            headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                                        }}
                                        style={{ width: '100%', height: '100%' }}
                                        contentFit="cover"
                                        transition={300}
                                    />
                                    <View className="absolute bottom-2.5 right-2.5 flex-row items-center gap-1 rounded-xl bg-slate-900/75 px-3 py-1.5">
                                        <Ionicons name="scan-outline" size={13} color="#ffffff" />
                                        <Text className="text-xs font-semibold text-white">Ketuk untuk Perbesar</Text>
                                    </View>
                                </TouchableOpacity>
                            ) : (
                                <View className="rounded-2xl border border-dashed border-border bg-secondary/40 p-3.5">
                                    <View className="flex-row items-center">
                                        <Ionicons name="card-outline" size={26} color={uiColors.subtleForeground} />
                                        <View className="ml-3 flex-1">
                                            <Text className="text-xs font-bold text-foreground">Belum Ada Foto KTP</Text>
                                            <Text className="mt-0.5 text-[11px] text-muted-foreground">
                                                Foto identitas KTP belum diunggah untuk penghuni ini.
                                            </Text>
                                        </View>
                                    </View>
                                    <TouchableOpacity
                                        className="mt-3 flex-row items-center justify-center gap-1.5 rounded-xl bg-accent py-2"
                                        onPress={() => openEditModal(selectedTenant)}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons name="cloud-upload-outline" size={15} color={uiColors.navyRoyal} />
                                        <Text className="text-xs font-bold text-navy-royal">Unggah Foto KTP Sekarang</Text>
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>

                        <View className="mb-3 rounded-2xl border border-border bg-secondary/40 p-3.5">
                            <View className="mb-1 flex-row items-center gap-1.5">
                                <Ionicons name="location-outline" size={15} color={uiColors.mutedForeground} />
                                <Text className="text-xs font-medium text-muted-foreground">Alamat Asal</Text>
                            </View>
                            <Text className="text-xs leading-5 text-foreground">
                                {selectedTenant?.address || '-'}
                            </Text>
                        </View>

                        {renderDetailRow('Tanggal Masuk', formatDate(selectedTenant?.entry_date))}
                        {selectedTenant?.exit_date ? renderDetailRow('Tanggal Keluar', formatDate(selectedTenant.exit_date)) : null}
                        {renderDetailRow('Kontak Darurat', selectedTenant?.emergency_contact_name)}
                        {renderDetailRow('No. HP Darurat', selectedTenant?.emergency_contact_phone, true)}

                        <View className="mb-3 mt-2 flex-row items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5">
                            <Ionicons name="bed-outline" size={14} color={uiColors.secondaryForeground} />
                            <Text className="text-xs font-bold text-secondary-foreground">Informasi Kamar</Text>
                        </View>

                        {renderDetailRow('Nomor Kamar', selectedTenant?.room?.room_number ? `Kamar ${selectedTenant.room.room_number}` : '-')}
                        {renderDetailRow(
                            'Tipe Kamar',
                            selectedTenant?.room?.type
                                ? selectedTenant.room.type === 'singlenoac'
                                    ? 'Single No AC'
                                    : selectedTenant.room.type === 'singleac'
                                    ? 'Single AC'
                                    : selectedTenant.room.type
                                : '-'
                        )}
                        {renderDetailRow(
                            'Harga Sewa',
                            selectedTenant?.room?.price ? formatRupiah(selectedTenant.room.price) : '-'
                        )}
                        {renderDetailRow(
                            'Ukuran Kamar',
                            selectedTenant?.room?.size ? `${selectedTenant.room.size} m²` : '-'
                        )}

                        <View className="mb-3 mt-2 flex-row items-center gap-1.5 rounded-lg bg-secondary px-3 py-1.5">
                            <Ionicons name="stats-chart-outline" size={14} color={uiColors.secondaryForeground} />
                            <Text className="text-xs font-bold text-secondary-foreground">Statistik Sewa</Text>
                        </View>

                        <View className="mb-4 flex-row flex-wrap justify-between gap-y-2.5">
                            <View className="w-[48.5%] rounded-2xl border border-border bg-secondary/40 p-3">
                                <Text className="text-[11px] text-muted-foreground">Total Bayar</Text>
                                <Text className="mt-0.5 text-sm font-bold text-foreground">
                                    {selectedTenant?.payments_count ?? selectedTenant?.payments?.length ?? 0} Kali
                                </Text>
                            </View>
                            <View className="w-[48.5%] rounded-2xl border border-border bg-secondary/40 p-3">
                                <Text className="text-[11px] text-muted-foreground">Total Pengeluaran</Text>
                                <Text className="mt-0.5 text-sm font-bold text-emerald-600" numberOfLines={1}>
                                    {formatRupiah(
                                        (selectedTenant?.payments || []).reduce(
                                            (acc, p) => acc + Number(p.total || p.amount || 0),
                                            0
                                        )
                                    )}
                                </Text>
                            </View>
                            <View className="w-[48.5%] rounded-2xl border border-border bg-secondary/40 p-3">
                                <Text className="text-[11px] text-muted-foreground">Total Keluhan</Text>
                                <Text className="mt-0.5 text-sm font-bold text-foreground">
                                    {selectedTenant?.complaints_count ?? selectedTenant?.complaints?.length ?? 0} Keluhan
                                </Text>
                            </View>
                            <View className="w-[48.5%] rounded-2xl border border-border bg-secondary/40 p-3">
                                <Text className="text-[11px] text-muted-foreground">Lama Tinggal</Text>
                                <Text className="mt-0.5 text-sm font-bold text-foreground" numberOfLines={1}>
                                    {calculateStayDuration(
                                        selectedTenant?.entry_date,
                                        selectedTenant?.exit_date,
                                        selectedTenant?.status
                                    )}
                                </Text>
                            </View>
                        </View>
                    </View>
                </ScrollView>

                <View className="mt-2 flex-row gap-2">
                    <TouchableOpacity
                        className="flex-1 items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 py-2.5"
                        onPress={() => handleDelete(selectedTenant)}
                    >
                        <Ionicons name="trash-outline" size={17} color={uiColors.destructive} />
                        <Text className="text-[11px] font-bold text-destructive">Hapus</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="flex-1 items-center justify-center gap-1 rounded-xl bg-navy-royal py-2.5"
                        onPress={() => openEditModal(selectedTenant)}
                    >
                        <Ionicons name="create-outline" size={17} color="#ffffff" />
                        <Text className="text-[11px] font-bold text-white">Edit</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="flex-1 items-center justify-center gap-1 rounded-xl bg-warning py-2.5"
                        onPress={() => fetchPayments(selectedTenant)}
                    >
                        <Ionicons name="receipt-outline" size={17} color="#ffffff" />
                        <Text className="text-[11px] font-bold text-white">Histori</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="flex-1 items-center justify-center gap-1 rounded-xl bg-slate-500 py-2.5"
                        onPress={() => setDetailVisible(false)}
                    >
                        <Ionicons name="close" size={17} color="#ffffff" />
                        <Text className="text-[11px] font-bold text-white">Tutup</Text>
                    </TouchableOpacity>
                </View>
            </SmoothModal>

            <SmoothModal
                visible={paymentModalVisible}
                onClose={() => setPaymentModalVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 6, minHeight: '55%', maxHeight: '85%', paddingBottom: insets.bottom + 16 }}
            >
                <View className="items-center py-3">
                    <Ionicons name="receipt-outline" size={32} color={uiColors.navyRoyal} />
                    <Text className="mt-1 text-lg font-bold text-foreground">Riwayat Pembayaran</Text>
                    <Text className="text-xs text-muted-foreground">
                        {selectedTenant?.name || selectedTenant?.user?.name}
                    </Text>
                </View>

                <View className="flex-1">
                    {paymentLoading ? (
                        <ActivityIndicator size="large" color={uiColors.navyRoyal} style={{ marginVertical: 40 }} />
                    ) : paymentHistory.length === 0 ? (
                        <View className="my-10 items-center">
                            <Ionicons name="document-text-outline" size={48} color={uiColors.input} />
                            <Text className="mt-2.5 text-sm text-muted-foreground">Belum ada catatan pembayaran</Text>
                        </View>
                    ) : (
                        <ScrollView showsVerticalScrollIndicator={false}>
                            {paymentHistory.map((p, i) => {
                                const isPaid = p.status === 'paid' || p.status === 'success' || p.status === 'lunas';
                                return (
                                    <Card key={p.uuid || i} className="mb-2.5">
                                        <CardContent className="flex-row items-center justify-between p-3.5 pt-3.5">
                                            <View className="flex-1">
                                                <Text className="text-xs font-bold text-primary">
                                                    #{p.invoice_number || 'INV'}
                                                </Text>
                                                <Text className="mt-0.5 text-xs text-muted-foreground">
                                                    Periode: {p.period_month ? formatDate(p.period_month) : '-'}
                                                </Text>
                                                <Text className="mt-1 text-sm font-bold text-foreground">
                                                    {formatRupiah(p.total || p.amount)}
                                                </Text>
                                            </View>
                                            <Badge variant={isPaid ? 'softSuccess' : 'softWarning'}>
                                                <Text>{isPaid ? 'LUNAS' : 'PENDING'}</Text>
                                            </Badge>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </ScrollView>
                    )}
                </View>

                <Button variant="navy" className="mt-3" onPress={() => setPaymentModalVisible(false)}>
                    <Text className="font-bold text-white">Tutup</Text>
                </Button>
            </SmoothModal>

            <Modal
                visible={modalVisible}
                animationType="slide"
                onRequestClose={() => setModalVisible(false)}
                statusBarTranslucent
            >
                <View style={{ paddingTop: insets.top }} className="flex-1 bg-background">
                    <View className="flex-row items-center justify-between border-b border-border bg-card px-5 py-4">
                        <Text className="text-lg font-bold text-foreground">
                            {editMode ? 'Edit Data Penghuni' : 'Tambah Penghuni Baru'}
                        </Text>
                        <TouchableOpacity onPress={() => setModalVisible(false)}>
                            <Ionicons name="close" size={26} color={uiColors.secondaryForeground} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        {editMode && (
                            <View className="mb-4 rounded-2xl border border-border bg-card p-4">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    Status Penghuni *
                                </Label>
                                <View className="flex-row gap-2.5">
                                    <TouchableOpacity
                                        className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border py-2.5 ${
                                            form.status === 'active'
                                                ? 'border-emerald-500 bg-emerald-50'
                                                : 'border-border bg-background'
                                        }`}
                                        onPress={() => setForm({ ...form, status: 'active', exit_date: '' })}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons
                                            name="checkmark-circle"
                                            size={18}
                                            color={form.status === 'active' ? uiColors.success : uiColors.subtleForeground}
                                        />
                                        <Text
                                            className={`text-xs font-bold ${
                                                form.status === 'active' ? 'text-emerald-700' : 'text-muted-foreground'
                                            }`}
                                        >
                                            Aktif (Menempati)
                                        </Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border py-2.5 ${
                                            form.status === 'inactive'
                                                ? 'border-red-500 bg-red-50'
                                                : 'border-border bg-background'
                                        }`}
                                        onPress={() =>
                                            setForm({
                                                ...form,
                                                status: 'inactive',
                                                exit_date: form.exit_date || new Date().toISOString().split('T')[0],
                                            })
                                        }
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons
                                            name="close-circle"
                                            size={18}
                                            color={form.status === 'inactive' ? uiColors.destructive : uiColors.subtleForeground}
                                        />
                                        <Text
                                            className={`text-xs font-bold ${
                                                form.status === 'inactive' ? 'text-red-700' : 'text-muted-foreground'
                                            }`}
                                        >
                                            Nonaktif (Keluar)
                                        </Text>
                                    </TouchableOpacity>
                                </View>

                                {form.status === 'inactive' && (
                                    <View className="mt-3">
                                        <Label className="mb-1.5 text-xs font-bold text-secondary-foreground">
                                            Tanggal Keluar
                                        </Label>
                                        <Input
                                            className="bg-background"
                                            placeholder="YYYY-MM-DD"
                                            value={form.exit_date}
                                            onChangeText={(v) => setForm({ ...form, exit_date: v })}
                                        />
                                        <Text className="mt-1.5 text-[11px] leading-4 text-muted-foreground">
                                            💡 Mengubah status menjadi Nonaktif akan menandai kamar kos terkait sebagai tersedia (available) kembali.
                                        </Text>
                                    </View>
                                )}
                            </View>
                        )}

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Pilih Kamar *
                        </Label>
                        <TouchableOpacity
                            className="mb-4 h-12 flex-row items-center rounded-xl border border-input bg-card px-3.5"
                            onPress={() => setRoomModalVisible(true)}
                        >
                            <Ionicons name="bed-outline" size={20} color={uiColors.primary} />
                            <Text
                                className={`ml-2.5 flex-1 text-sm font-medium ${
                                    form.room_id ? 'text-foreground' : 'text-muted-foreground'
                                }`}
                            >
                                {form.room_id
                                    ? `Kamar ${roomList.find((r) => (r.uuid || r.id) === form.room_id)?.room_number || '-'}`
                                    : 'Klik untuk memilih kamar kost...'}
                            </Text>
                            <Ionicons name="chevron-down" size={18} color={uiColors.subtleForeground} />
                        </TouchableOpacity>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Nama Lengkap *
                        </Label>
                        <Input
                            className="mb-4"
                            placeholder="Contoh: Budi Santoso"
                            value={form.name}
                            onChangeText={(v) => setForm({ ...form, name: v })}
                        />

                        <View className="mb-4 flex-row gap-3">
                            <View className="flex-1">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    Email *
                                </Label>
                                <Input
                                    placeholder="budi@gmail.com"
                                    autoCapitalize="none"
                                    keyboardType="email-address"
                                    value={form.email}
                                    onChangeText={(v) => setForm({ ...form, email: v })}
                                />
                            </View>
                            <View className="flex-1">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    No. HP / WA *
                                </Label>
                                <Input
                                    placeholder="0812..."
                                    keyboardType="phone-pad"
                                    value={form.phone}
                                    onChangeText={(v) => setForm({ ...form, phone: v })}
                                />
                            </View>
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Nomor KTP *
                        </Label>
                        <Input
                            className="mb-4"
                            placeholder="3201..."
                            keyboardType="numeric"
                            value={form.id_card}
                            onChangeText={(v) => setForm({ ...form, id_card: v })}
                        />

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Alamat Asal
                        </Label>
                        <Input
                            className="mb-4 h-20 py-3"
                            multiline
                            textAlignVertical="top"
                            placeholder="Alamat asal sesuai KTP"
                            value={form.address}
                            onChangeText={(v) => setForm({ ...form, address: v })}
                        />

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Foto Identitas KTP (Opsional)
                        </Label>
                        {photo || currentPhotoUrl ? (
                            <View className="relative mb-3 h-44 overflow-hidden rounded-2xl border border-border bg-secondary">
                                <Image
                                    source={{
                                        uri: photo || currentPhotoUrl,
                                        headers: !photo && currentPhotoUrl && authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                                    }}
                                    style={{ width: '100%', height: '100%' }}
                                    contentFit="cover"
                                />
                                <TouchableOpacity
                                    className="absolute right-2.5 top-2.5 h-8 w-8 items-center justify-center rounded-full bg-destructive"
                                    onPress={() => {
                                        setPhoto(null);
                                        setCurrentPhotoUrl(null);
                                    }}
                                >
                                    <Ionicons name="trash-outline" size={16} color="#ffffff" />
                                </TouchableOpacity>
                            </View>
                        ) : null}

                        <View className="mb-4 flex-row gap-2.5">
                            <TouchableOpacity
                                className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-input bg-card py-3"
                                onPress={pickImageFromGallery}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="images-outline" size={18} color={uiColors.secondaryForeground} />
                                <Text className="text-xs font-bold text-secondary-foreground">
                                    {photo || currentPhotoUrl ? 'Ganti dari Galeri' : 'Pilih dari Galeri'}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-input bg-card py-3"
                                onPress={takePhotoWithCamera}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="camera-outline" size={18} color={uiColors.secondaryForeground} />
                                <Text className="text-xs font-bold text-secondary-foreground">
                                    {photo || currentPhotoUrl ? 'Ambil Ulang' : 'Foto Kamera'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Tanggal Masuk
                        </Label>
                        <Input
                            className="mb-4"
                            placeholder="YYYY-MM-DD"
                            value={form.entry_date}
                            onChangeText={(v) => setForm({ ...form, entry_date: v })}
                        />

                        {editMode ? (
                            <View className="mb-4">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    Password Baru (kosongkan jika tidak ganti)
                                </Label>
                                <Input
                                    placeholder="Password baru..."
                                    secureTextEntry
                                    value={form.password}
                                    onChangeText={(v) => setForm({ ...form, password: v })}
                                />
                            </View>
                        ) : null}

                        <Separator className="my-4" />
                        <Text className="mb-3 text-sm font-bold text-foreground">Kontak Darurat</Text>

                        <View className="mb-6 flex-row gap-3">
                            <View className="flex-1">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    Hubungan
                                </Label>
                                <Input
                                    placeholder="Orang Tua / Saudara"
                                    value={form.emergency_contact_name}
                                    onChangeText={(v) => setForm({ ...form, emergency_contact_name: v })}
                                />
                            </View>
                            <View className="flex-1">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    No. HP Darurat
                                </Label>
                                <Input
                                    placeholder="0813..."
                                    keyboardType="phone-pad"
                                    value={form.emergency_contact_phone}
                                    onChangeText={(v) => setForm({ ...form, emergency_contact_phone: v })}
                                />
                            </View>
                        </View>

                        <Button variant="navy" className="h-14 rounded-2xl" onPress={handleSave}>
                            <Text className="text-sm font-bold text-white">
                                {editMode ? 'SIMPAN PERUBAHAN' : 'DAFTARKAN PENGHUNI'}
                            </Text>
                        </Button>
                    </ScrollView>
                </View>
            </Modal>

            <Modal
                visible={roomModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setRoomModalVisible(false)}
                statusBarTranslucent
            >
                <View className="flex-1 items-center justify-center bg-slate-900/60 p-5">
                    <TouchableWithoutFeedback onPress={() => setRoomModalVisible(false)}>
                        <View className="absolute inset-0" />
                    </TouchableWithoutFeedback>
                    <View className="max-h-[75%] w-full max-w-[440px] rounded-3xl bg-card p-5 shadow-2xl">
                        <Text className="mb-3 text-center text-base font-bold text-foreground">
                            {editMode ? 'Pilih Kamar' : 'Pilih Kamar Tersedia'}
                        </Text>
                        <FlatList
                            data={roomList}
                            keyExtractor={(item) => (item.uuid || item.id || Math.random()).toString()}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    className="flex-row items-center border-b border-border py-3"
                                    onPress={() => {
                                        setForm({ ...form, room_id: item.uuid || item.id });
                                        setRoomModalVisible(false);
                                    }}
                                >
                                    <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
                                        <Ionicons name="business" size={20} color={uiColors.navyRoyal} />
                                    </View>
                                    <View className="ml-3 flex-1">
                                        <Text className="text-sm font-bold text-foreground">
                                            Kamar {item.room_number}
                                        </Text>
                                        <Text className="text-xs text-muted-foreground">
                                            {formatRupiah(item.price)} • {item.status?.toUpperCase()}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            )}
                            ListEmptyComponent={
                                <Text className="py-6 text-center text-sm text-muted-foreground">
                                    Tidak ada kamar tersedia.
                                </Text>
                            }
                        />
                        <Button variant="secondary" className="mt-3" onPress={() => setRoomModalVisible(false)}>
                            <Text className="font-semibold text-secondary-foreground">Batal</Text>
                        </Button>
                    </View>
                </View>
            </Modal>

            <SmoothModal
                visible={showSuccessModal}
                onClose={() => {
                    setShowSuccessModal(false);
                    setSuccessTenantData(null);
                }}
                type="center"
                contentStyle={{ padding: 22, maxWidth: 440 }}
            >
                <View className="items-center">
                    <View className="mb-3 h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
                        <Ionicons name="checkmark-circle" size={46} color={uiColors.success} />
                    </View>
                    <Text className="text-center text-lg font-bold text-foreground">
                        Penghuni Berhasil Didaftarkan!
                    </Text>
                    <Text className="mb-4 mt-1 text-center text-xs leading-5 text-muted-foreground">
                        Data penghuni telah tersimpan dan bot telah menjadwalkan pesan sambutan.
                    </Text>

                    <View className="mb-4 w-full rounded-2xl border border-border bg-secondary/40 p-4">
                        <SuccessRow label="Nama Penghuni" value={successTenantData?.name || '-'} bold />
                        <SuccessRow label="Nomor Kamar" value={`Kamar ${successTenantData?.roomNumber || '-'}`} />
                        <SuccessRow label="No. WhatsApp" value={successTenantData?.phone || '-'} />
                        <SuccessRow label="Email Login" value={successTenantData?.email || '-'} isLast />
                    </View>

                    <Button
                        className="mb-2.5 w-full gap-2 bg-[#16a34a]"
                        onPress={() => {
                            if (successTenantData?.waUrl) {
                                Linking.openURL(successTenantData.waUrl).catch(() => {
                                    showAlert('Error', 'Gagal membuka aplikasi WhatsApp.', 'error');
                                });
                            } else if (successTenantData?.messageText && successTenantData?.phone) {
                                const cleanPhone = successTenantData.phone.replace(/\D/g, '');
                                const waPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;
                                const fallbackUrl = `https://wa.me/${waPhone}?text=${encodeURIComponent(successTenantData.messageText)}`;
                                Linking.openURL(fallbackUrl).catch(() => {
                                    showAlert('Error', 'Gagal membuka aplikasi WhatsApp.', 'error');
                                });
                            } else {
                                showAlert('Info', 'Tautan WhatsApp tidak tersedia.', 'info');
                            }
                        }}
                    >
                        <Ionicons name="logo-whatsapp" size={18} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">Kirim Sambutan via WhatsApp</Text>
                    </Button>

                    <Button
                        variant="secondary"
                        className="w-full"
                        onPress={() => {
                            setShowSuccessModal(false);
                            setSuccessTenantData(null);
                        }}
                    >
                        <Text className="text-xs font-semibold text-secondary-foreground">Selesai & Tutup</Text>
                    </Button>
                </View>
            </SmoothModal>

            <Modal
                visible={Boolean(fullPhotoUrl)}
                transparent
                animationType="fade"
                onRequestClose={() => setFullPhotoUrl(null)}
                statusBarTranslucent
            >
                <View className="flex-1 items-center justify-center bg-black/95 p-4">
                    <TouchableWithoutFeedback onPress={() => setFullPhotoUrl(null)}>
                        <View className="absolute inset-0" />
                    </TouchableWithoutFeedback>
                    <StatusBar barStyle="light-content" backgroundColor="#000000" />
                    <TouchableOpacity
                        style={{ top: insets.top + 16 }}
                        className="absolute right-5 z-10 rounded-full bg-white/15 p-2"
                        onPress={() => setFullPhotoUrl(null)}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                    >
                        <Ionicons name="close" size={24} color="#ffffff" />
                    </TouchableOpacity>

                    {fullPhotoUrl ? (
                        <Image
                            source={{
                                uri: fullPhotoUrl,
                                headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                            }}
                            style={{ width: '100%', height: '80%' }}
                            contentFit="contain"
                        />
                    ) : null}
                </View>
            </Modal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onClose={() => setAlertConfig({ ...alertConfig, visible: false })}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}

const SuccessRow = ({ label, value, bold = false, isLast = false }) => (
    <View className={`flex-row items-center justify-between gap-4 ${isLast ? '' : 'mb-2'}`}>
        <Text className="text-xs text-muted-foreground">{label}</Text>
        <Text className={`flex-1 text-right text-xs ${bold ? 'font-bold text-foreground' : 'font-semibold text-foreground'}`}>
            {value}
        </Text>
    </View>
);
