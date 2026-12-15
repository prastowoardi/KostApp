import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import ScreenHeader from '../../components/ScreenHeader';
import SmoothModal from '../../components/SmoothModal';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Label } from '../../components/ui/label';
import api from '../../helpers/api';
import { uiColors } from '../../lib/theme';

const CATEGORIES = [
    { id: 'facility', label: 'Fasilitas' },
    { id: 'cleanliness', label: 'Kebersihan' },
    { id: 'security', label: 'Keamanan' },
    { id: 'other', label: 'Lainnya' },
];

const PRIORITIES = [
    { id: 'low', label: 'Rendah', activeClass: 'border-emerald-500 bg-emerald-500' },
    { id: 'medium', label: 'Sedang', activeClass: 'border-amber-500 bg-amber-500' },
    { id: 'high', label: 'Mendesak / Tinggi', activeClass: 'border-red-500 bg-red-500' },
];

export default function ReportScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [loading, setLoading] = useState(false);
    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('facility');
    const [priority, setPriority] = useState('medium');
    const [images, setImages] = useState([]);
    const [photoPickerVisible, setPhotoPickerVisible] = useState(false);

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
        setPhotoPickerVisible(true);
    };

    const openCamera = async () => {
        setPhotoPickerVisible(false);
        const { status } = await ImagePicker.requestCameraPermissionsAsync();
        if (status !== 'granted') return showAlert('Izin Ditolak', 'Aplikasi butuh akses kamera.', 'error');

        const result = await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            aspect: [4, 3],
            quality: 0.5,
        });

        if (!result.canceled && result.assets?.[0]?.uri) {
            setImages((prev) => [...prev, result.assets[0].uri]);
        }
    };

    const openLibrary = async () => {
        setPhotoPickerVisible(false);
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') return showAlert('Izin Ditolak', 'Aplikasi butuh akses galeri.', 'error');

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsMultipleSelection: true,
            selectionLimit: 5 - images.length,
            quality: 0.5,
        });

        if (!result.canceled && result.assets) {
            const newUris = result.assets.map((asset) => asset.uri);
            setImages((prev) => [...prev, ...newUris].slice(0, 5));
        }
    };

    const removeImage = (index) => {
        setImages((prev) => prev.filter((_, i) => i !== index));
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

            if (images.length > 0) {
                images.forEach((uri, index) => {
                    const fileName = uri.split('/').pop() || `img_${index}.jpg`;
                    const match = /\.(\w+)$/.exec(fileName);
                    const type = match ? `image/${match[1]}` : 'image/jpeg';

                    formData.append('images[]', {
                        uri: Platform.OS === 'ios' ? uri.replace('file://', '') : uri,
                        name: fileName,
                        type,
                    });
                });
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
            const msg = e.response?.data?.message || 'Gagal mengirim laporan keluhan.';
            showAlert('Gagal Mengirim', msg, 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScreenHeader title="Buat Laporan Keluhan" />

            <ScrollView
                contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                    <Card className="mx-auto w-full max-w-[680px]">
                        <CardContent className="p-5 pt-5">
                            <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                Judul Keluhan *
                            </Label>
                            <Input
                                className="mb-4 bg-background"
                                placeholder="Contoh: AC kamar bocor / lampu mati"
                                value={title}
                                onChangeText={setTitle}
                            />

                            <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                Kategori
                            </Label>
                            <View className="mb-4 flex-row flex-wrap gap-2">
                                {CATEGORIES.map((cat) => {
                                    const isSelected = category === cat.id;
                                    return (
                                        <TouchableOpacity
                                            key={cat.id}
                                            className={`rounded-xl border px-3.5 py-2 ${
                                                isSelected
                                                    ? 'border-primary bg-primary'
                                                    : 'border-border bg-secondary'
                                            }`}
                                            onPress={() => setCategory(cat.id)}
                                        >
                                            <Text
                                                className={`text-xs font-semibold ${
                                                    isSelected ? 'text-white' : 'text-secondary-foreground'
                                                }`}
                                            >
                                                {cat.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                Tingkat Prioritas
                            </Label>
                            <View className="mb-4 flex-row flex-wrap gap-2">
                                {PRIORITIES.map((prio) => {
                                    const isSelected = priority === prio.id;
                                    return (
                                        <TouchableOpacity
                                            key={prio.id}
                                            className={`rounded-xl border px-3.5 py-2 ${
                                                isSelected ? prio.activeClass : 'border-border bg-secondary'
                                            }`}
                                            onPress={() => setPriority(prio.id)}
                                        >
                                            <Text
                                                className={`text-xs font-semibold ${
                                                    isSelected ? 'font-bold text-white' : 'text-secondary-foreground'
                                                }`}
                                            >
                                                {prio.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                Deskripsi Detail Keluhan *
                            </Label>
                            <Input
                                className="mb-4 min-h-[110px] bg-background py-3"
                                placeholder="Jelaskan kendala yang dialami secara rinci agar pengelola dapat segera menanganinya..."
                                multiline
                                textAlignVertical="top"
                                value={description}
                                onChangeText={setDescription}
                            />

                            <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                Lampiran Foto (Maksimal 5)
                            </Label>
                            <View className="mb-6 flex-row flex-wrap gap-3">
                                {images.map((uri, index) => (
                                    <View key={index} className="relative h-24 w-24 overflow-hidden rounded-2xl border border-border">
                                        <Image source={{ uri }} className="h-full w-full" />
                                        <TouchableOpacity
                                            className="absolute right-1.5 top-1.5 h-6 w-6 items-center justify-center rounded-full bg-destructive"
                                            onPress={() => removeImage(index)}
                                        >
                                            <Ionicons name="close" size={14} color="#ffffff" />
                                        </TouchableOpacity>
                                    </View>
                                ))}

                                {images.length < 5 ? (
                                    <TouchableOpacity
                                        className="h-24 w-24 items-center justify-center rounded-2xl border border-dashed border-primary/50 bg-accent"
                                        onPress={handlePickImage}
                                    >
                                        <Ionicons name="camera-outline" size={24} color={uiColors.primary} />
                                        <Text className="mt-1 text-xs font-bold text-primary">Tambah</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>

                            <Button
                                className="h-14 overflow-hidden rounded-2xl p-0"
                                onPress={submitComplaint}
                                disabled={loading}
                            >
                                <LinearGradient
                                    colors={['#0f172a', '#1e3a8a']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    className="h-full w-full items-center justify-center"
                                >
                                    {loading ? (
                                        <ActivityIndicator color="#ffffff" />
                                    ) : (
                                        <Text className="text-sm font-bold tracking-wider text-white">
                                            KIRIM LAPORAN SEKARANG
                                        </Text>
                                    )}
                                </LinearGradient>
                            </Button>
                        </CardContent>
                    </Card>
                </KeyboardAvoidingView>
            </ScrollView>

            <SmoothModal
                visible={photoPickerVisible}
                onClose={() => setPhotoPickerVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: insets.bottom + 20 }}
            >
                <Text className="mb-1 text-center text-lg font-bold text-foreground">Pilih Foto Bukti</Text>
                <Text className="mb-4 text-center text-xs text-muted-foreground">Ambil foto dari kamera atau galeri</Text>

                <View className="gap-2.5">
                    <TouchableOpacity
                        className="flex-row items-center rounded-2xl border border-border bg-secondary/50 p-4"
                        onPress={openCamera}
                    >
                        <View className="h-10 w-10 items-center justify-center rounded-xl bg-emerald-50">
                            <Ionicons name="camera-outline" size={22} color={uiColors.successDark} />
                        </View>
                        <Text className="ml-3 flex-1 text-sm font-bold text-foreground">Ambil dari Kamera</Text>
                        <Ionicons name="chevron-forward" size={18} color={uiColors.subtleForeground} />
                    </TouchableOpacity>

                    <TouchableOpacity
                        className="flex-row items-center rounded-2xl border border-border bg-secondary/50 p-4"
                        onPress={openLibrary}
                    >
                        <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
                            <Ionicons name="images-outline" size={22} color={uiColors.primary} />
                        </View>
                        <Text className="ml-3 flex-1 text-sm font-bold text-foreground">Pilih dari Galeri</Text>
                        <Ionicons name="chevron-forward" size={18} color={uiColors.subtleForeground} />
                    </TouchableOpacity>

                    <Button variant="secondary" className="mt-1" onPress={() => setPhotoPickerVisible(false)}>
                        <Text className="font-semibold text-secondary-foreground">Batal</Text>
                    </Button>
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
