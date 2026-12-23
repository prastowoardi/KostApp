import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Platform,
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
import SmoothModal from '../../components/SmoothModal';
import api, { clearAuthSession } from '../../helpers/api';
import { resolveImageUpload } from '../../helpers/formatters';
import styles from '../../styles/tenantReport.styles';

const CATEGORIES = [
    { id: 'facility', label: 'Fasilitas' },
    { id: 'cleanliness', label: 'Kebersihan' },
    { id: 'security', label: 'Keamanan' },
    { id: 'other', label: 'Lainnya' },
];

const PRIORITIES = [
    { id: 'low', label: 'Rendah', color: '#10b981' },
    { id: 'medium', label: 'Sedang', color: '#f59e0b' },
    { id: 'high', label: 'Mendesak / Tinggi', color: '#ef4444' },
];

export default function ReportScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [loading, setLoading] = useState(false);
    const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
    const descriptionInputRef = useRef(null);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('facility');
    const [priority, setPriority] = useState('medium');
    const [images, setImages] = useState([]);
    const [imageAssets, setImageAssets] = useState([]);

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'success',
        onClose: () => {},
    });

    const showAlert = (title, message, type = 'success', onClose = null) => {
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
            onClose: () => {
                setAlertConfig((prev) => ({ ...prev, visible: false }));
                if (onClose) onClose();
            },
        });
    };

    const handlePickImage = () => {
        if (images.length >= 5) {
            return showAlert('Maksimal', 'Anda hanya dapat melampirkan maksimal 5 foto.', 'warning');
        }
        setPhotoSheetVisible(true);
    };

    const openCamera = async () => {
        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') return showAlert('Izin Ditolak', 'Aplikasi butuh akses kamera.', 'error');

            // Omit options map so Android R8 RecordTypeConverter does not crash on stripped fields.
            const result = await ImagePicker.launchCameraAsync();

            if (!result.canceled && result.assets?.[0]?.uri) {
                const asset = result.assets[0];
                setImages((prev) => [...prev, asset.uri].slice(0, 5));
                setImageAssets((prev) => [...prev, asset].slice(0, 5));
            }
        } catch (err) {
            console.log('Camera Error:', err?.message || err);
            showAlert('Gagal Membuka Kamera', 'Terjadi kesalahan saat mengambil foto.', 'error');
        }
    };

    const openLibrary = async () => {
        try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') return showAlert('Izin Ditolak', 'Aplikasi butuh akses galeri.', 'error');

            // Omit options map to avoid Android R8 RecordTypeConverter crash.
            const result = await ImagePicker.launchImageLibraryAsync();

            if (!result.canceled && result.assets) {
                const validAssets = result.assets.filter((asset) => Boolean(asset?.uri));
                const newUris = validAssets.map((asset) => asset.uri);
                setImages((prev) => [...prev, ...newUris].slice(0, 5));
                setImageAssets((prev) => [...prev, ...validAssets].slice(0, 5));
            }
        } catch (err) {
            console.log('Library Error:', err?.message || err);
            showAlert('Gagal Membuka Galeri', 'Terjadi kesalahan saat memilih foto.', 'error');
        }
    };

    const removeImage = (index) => {
        setImages((prev) => prev.filter((_, i) => i !== index));
        setImageAssets((prev) => prev.filter((_, i) => i !== index));
    };

    const submitComplaint = async () => {
        if (!title.trim()) {
            return showAlert('Data Belum Lengkap', 'Silakan tuliskan judul keluhan.', 'warning');
        }
        if (!description.trim()) {
            return showAlert('Data Belum Lengkap', 'Silakan berikan deskripsi detail keluhan.', 'warning');
        }

        setLoading(true);
        try {
            const formData = new FormData();

            formData.append('title', title.trim());
            formData.append('description', description.trim());
            formData.append('category', category);
            formData.append('priority', priority);

            // Upload Gambar
            if (images.length > 0) {
                for (let index = 0; index < images.length; index += 1) {
                    const uri = images[index];
                    const asset = imageAssets[index] || uri;
                    const upload = resolveImageUpload(asset, {
                        prefix: `complaint_${index}`,
                        allowedExts: ['jpg', 'jpeg', 'png', 'webp'],
                    });
                    if (upload.error) {
                        setLoading(false);
                        return showAlert('File Tidak Valid', upload.error, 'warning');
                    }
                    if (Platform.OS === 'web') {
                        const res = await fetch(upload.uri);
                        const blob = await res.blob();
                        if (blob.size > 5 * 1024 * 1024) {
                            setLoading(false);
                            return showAlert('File Terlalu Besar', 'Ukuran foto melebihi batas maksimal 5MB.', 'warning');
                        }
                        formData.append('images[]', blob, upload.name);
                    } else {
                        formData.append('images[]', {
                            uri: Platform.OS === 'ios' ? upload.uri.replace('file://', '') : upload.uri,
                            name: upload.name,
                            type: upload.type,
                        });
                    }
                }
            }

            await api.post('/complaints', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            showAlert('Berhasil Terkirim', 'Laporan keluhan Anda berhasil dikirim ke pengelola kost.', 'success', () => {
                router.replace('/tenant/complaint-history');
            });
        } catch (e) {
            console.log('Detail Error Complaint:', e.response?.data || e.message);
            const status = e.response?.status;
            const serverMsg = e.response?.data?.message || '';
            if (
                status === 401 ||
                (status === 403 && typeof serverMsg === 'string' && serverMsg.toLowerCase().includes('dinonaktifkan'))
            ) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            const msg = serverMsg || 'Gagal mengirim laporan keluhan.';
            showAlert('Gagal Mengirim', msg, 'error');
        } finally {
            setLoading(false);
        }
    };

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
                    <Text style={styles.headerTitle}>Buat Laporan Keluhan</Text>
                    <View style={{ width: 40 }} />
                </View>
            </LinearGradient>

            <KeyboardAwareView style={{ flex: 1 }}>
                <ScrollView
                    contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 30 }]}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.formCard}>
                        {/* Title */}
                        <Text style={styles.label}>Judul Keluhan *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Contoh: AC kamar bocor / lampu mati"
                            placeholderTextColor="#64748b"
                            value={title}
                            onChangeText={setTitle}
                            returnKeyType="next"
                            onSubmitEditing={() => descriptionInputRef.current?.focus()}
                        />

                        {/* Category */}
                        <Text style={styles.label}>Kategori</Text>
                        <View style={styles.chipGroup}>
                            {CATEGORIES.map((cat) => {
                                const isSelected = category === cat.id;
                                return (
                                    <TouchableOpacity
                                        key={cat.id}
                                        style={[styles.chip, isSelected && styles.chipActive]}
                                        onPress={() => setCategory(cat.id)}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: isSelected }}
                                    >
                                        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>
                                            {cat.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Priority */}
                        <Text style={styles.label}>Tingkat Prioritas</Text>
                        <View style={styles.chipGroup}>
                            {PRIORITIES.map((prio) => {
                                const isSelected = priority === prio.id;
                                return (
                                    <TouchableOpacity
                                        key={prio.id}
                                        style={[
                                            styles.chip,
                                            isSelected && { backgroundColor: prio.color, borderColor: prio.color },
                                        ]}
                                        onPress={() => setPriority(prio.id)}
                                        accessibilityRole="button"
                                        accessibilityState={{ selected: isSelected }}
                                    >
                                        <Text
                                            style={[
                                                styles.chipText,
                                                isSelected && { color: 'white', fontWeight: 'bold' },
                                            ]}
                                        >
                                            {prio.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        {/* Description */}
                        <Text style={styles.label}>Deskripsi Detail Keluhan *</Text>
                        <TextInput
                            ref={descriptionInputRef}
                            style={[styles.input, { minHeight: 100, textAlignVertical: 'top' }]}
                            placeholder="Jelaskan kendala yang dialami secara rinci agar pengelola dapat segera menanganinya..."
                            placeholderTextColor="#64748b"
                            multiline
                            value={description}
                            onChangeText={setDescription}
                        />

                        {/* Photos */}
                        <Text style={styles.label}>Lampiran Foto (Maksimal 5)</Text>
                        <View style={styles.imageGrid}>
                            {images.map((uri, index) => (
                                <View key={index} style={styles.imageWrapper}>
                                    <Image source={{ uri }} style={styles.imgPreview} />
                                    <TouchableOpacity
                                        style={styles.deleteBadge}
                                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                                        accessibilityRole="button"
                                        accessibilityLabel="Hapus foto lampiran"
                                        onPress={() => removeImage(index)}
                                    >
                                        <Ionicons name="close" size={14} color="white" />
                                    </TouchableOpacity>
                                </View>
                            ))}

                            {images.length < 5 ? (
                                <TouchableOpacity style={styles.addPhotoBtn} onPress={handlePickImage}>
                                    <Ionicons name="camera-outline" size={24} color="#2563eb" />
                                    <Text style={styles.addPhotoText}>Tambah</Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        {/* Submit */}
                        <TouchableOpacity
                            style={[styles.submitBtn, loading && { opacity: 0.8 }]}
                            onPress={submitComplaint}
                            disabled={loading}
                            activeOpacity={0.8}
                        >
                            <LinearGradient
                                colors={['#0f172a', '#1e3a8a']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.gradientBtn}
                            >
                                {loading ? (
                                    <ActivityIndicator color="white" />
                                ) : (
                                    <Text style={styles.submitBtnText}>KIRIM LAPORAN SEKARANG</Text>
                                )}
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAwareView>

            <SmoothModal
                visible={photoSheetVisible}
                onClose={() => setPhotoSheetVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 22, paddingTop: 6, paddingBottom: insets.bottom + 20 }}
            >
                <Text style={{ fontSize: 17, fontWeight: '700', color: '#0f172a', marginBottom: 4 }}>
                    Pilih Foto Bukti
                </Text>
                <Text style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
                    Ambil foto langsung dari kamera atau pilih dari galeri.
                </Text>
                <View style={{ gap: 10 }}>
                    <TouchableOpacity
                        onPress={() => {
                            setPhotoSheetVisible(false);
                            openCamera();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Ambil foto dari kamera"
                        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe', gap: 12 }}
                    >
                        <Ionicons name="camera-outline" size={20} color="#1e3a8a" />
                        <Text style={{ fontSize: 15, fontWeight: '600', color: '#1e3a8a' }}>Kamera</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => {
                            setPhotoSheetVisible(false);
                            openLibrary();
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Pilih foto dari galeri"
                        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#cbd5e1', gap: 12 }}
                    >
                        <Ionicons name="images-outline" size={20} color="#334155" />
                        <Text style={{ fontSize: 15, fontWeight: '600', color: '#334155' }}>Galeri</Text>
                    </TouchableOpacity>
                </View>
            </SmoothModal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onClose={alertConfig.onClose}
            />
        </View>
    );
}
