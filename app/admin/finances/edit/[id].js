import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Linking,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../../components/GlobalAlert';
import LoadingScreen from '../../../../components/LoadingScreen';
import ScreenHeader from '../../../../components/ScreenHeader';
import { Badge } from '../../../../components/ui/badge';
import { Button } from '../../../../components/ui/button';
import { Card, CardContent } from '../../../../components/ui/card';
import { Input } from '../../../../components/ui/input';
import { Label } from '../../../../components/ui/label';
import api from '../../../../helpers/api';
import {
    formatDate,
    getLocalDateString,
    getStorageUrl,
} from '../../../../helpers/formatters';
import { uiColors } from '../../../../lib/theme';

export default function EditTransaction() {
    const insets = useSafeAreaInsets();
    const router = useRouter();
    const { id } = useLocalSearchParams();

    const [fetching, setFetching] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [categories, setCategories] = useState({ income: [], expense: [] });

    const [existingReceipt, setExistingReceipt] = useState(null);
    const [newImage, setNewImage] = useState(null);
    const [removeReceipt, setRemoveReceipt] = useState(false);
    const [previewModalVisible, setPreviewModalVisible] = useState(false);

    const [form, setForm] = useState({
        type: 'expense',
        category: '',
        amount: '',
        transaction_date: getLocalDateString(),
        description: '',
        notes: '',
    });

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
                setAlertConfig((prev) => ({ ...prev, visible: false }));
                if (onConfirm) onConfirm();
            },
        });
    };

    useEffect(() => {
        const loadInitialData = async () => {
            if (!id || id === 'undefined') return;
            try {
                setFetching(true);
                const [financeRes, catRes] = await Promise.all([
                    api.get(`/admin/finances/${id}`),
                    api.get('/admin/categories'),
                ]);

                const data = financeRes.data?.data || financeRes.data;
                if (data) {
                    const rawAmount = data.amount ? String(Math.round(Number(data.amount))) : '';
                    let rawDate = data.transaction_date;
                    if (rawDate && rawDate.includes('T')) {
                        rawDate = rawDate.split('T')[0];
                    }

                    setForm({
                        type: data.type || 'expense',
                        category: data.category || '',
                        amount: rawAmount,
                        transaction_date: rawDate || getLocalDateString(),
                        description: data.description || '',
                        notes: data.notes || '',
                    });

                    const existingPath =
                        data.receipt_url ||
                        data.receipt_file ||
                        data.receipt_path ||
                        data.payment?.receipt_file ||
                        data.payment?.proof_of_payment ||
                        data.payment?.receipt_path ||
                        data.payment?.receipt_url;
                    if (existingPath) {
                        setExistingReceipt(getStorageUrl(existingPath));
                    }
                }

                setCategories({
                    income: catRes.data?.incomeCategories || [],
                    expense: catRes.data?.expenseCategories || [],
                });
            } catch (error) {
                console.log('Error load finance for edit:', error.response?.data || error.message);
                showAlert('Error', 'Gagal memuat data transaksi.', 'error', () => {
                    router.back();
                });
            } finally {
                setFetching(false);
            }
        };

        loadInitialData();
    }, [id, router]);

    const pickImage = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: false,
                quality: 0.7,
            });

            if (!result.canceled && result.assets?.[0]?.uri) {
                setNewImage(result.assets[0].uri);
                setRemoveReceipt(false);
            }
        } catch (error) {
            console.log('Error pick image:', error);
            showAlert('Gagal Memilih Foto', 'Terjadi kesalahan saat memilih foto dari galeri.', 'error');
        }
    };

    const handleDateConfirm = (date) => {
        const dateStr = getLocalDateString(date);
        setForm((prev) => ({ ...prev, transaction_date: dateStr }));
        setShowDatePicker(false);
    };

    const handleUpdate = async () => {
        const cleanAmount = parseInt(form.amount.toString().replace(/\D/g, '') || 0);

        if (!cleanAmount || cleanAmount <= 0) {
            return showAlert('Peringatan', 'Nominal transaksi harus lebih dari 0.', 'warning');
        }
        if (!form.category) {
            return showAlert('Peringatan', 'Silakan pilih kategori transaksi.', 'warning');
        }
        if (!form.description.trim()) {
            return showAlert('Peringatan', 'Deskripsi transaksi wajib diisi.', 'warning');
        }

        setSubmitting(true);
        try {
            const formData = new FormData();
            formData.append('_method', 'PUT');
            formData.append('type', form.type);
            formData.append('category', form.category);
            formData.append('amount', cleanAmount.toString());
            formData.append('transaction_date', form.transaction_date);
            formData.append('description', form.description.trim());
            formData.append('notes', form.notes || '');

            if (removeReceipt) {
                formData.append('remove_receipt', '1');
            }

            if (newImage) {
                const filename = `receipt_${Date.now()}.jpg`;
                if (Platform.OS === 'web') {
                    const response = await fetch(newImage);
                    const blob = await response.blob();
                    formData.append('receipt_file', blob, filename);
                } else {
                    formData.append('receipt_file', {
                        uri: newImage,
                        name: filename,
                        type: 'image/jpeg',
                    });
                }
            }

            await api.post(`/admin/finances/${id}`, formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            showAlert('Berhasil', 'Catatan keuangan berhasil diperbarui!', 'success', () => {
                router.back();
            });
        } catch (error) {
            console.log('Error update finance:', error.response?.data || error.message);
            const msg = error.response?.data?.message || 'Gagal memperbarui transaksi.';
            showAlert('Gagal', msg, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const currentCategoryList = form.type === 'income' ? categories.income : categories.expense;
    const activePreviewUri = newImage || (!removeReceipt ? existingReceipt : null);

    if (fetching) {
        return (
            <LoadingScreen
                title="Edit Transaksi"
                message="Menyiapkan data transaksi..."
                icon="create-outline"
            />
        );
    }

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScreenHeader title="Edit Transaksi Keuangan" />

            <ScrollView
                contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                <Card className="mx-auto w-full max-w-[680px]">
                    <CardContent className="p-5 pt-5">
                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Jenis Transaksi *
                        </Label>
                        <View className="mb-4 flex-row gap-2.5">
                            <TouchableOpacity
                                className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl border py-3 ${
                                    form.type === 'expense'
                                        ? 'border-destructive bg-destructive'
                                        : 'border-border bg-secondary'
                                }`}
                                onPress={() => setForm((prev) => ({ ...prev, type: 'expense', category: '' }))}
                            >
                                <Ionicons
                                    name="arrow-up-circle"
                                    size={18}
                                    color={form.type === 'expense' ? '#ffffff' : uiColors.destructive}
                                />
                                <Text
                                    className={`text-sm font-bold ${
                                        form.type === 'expense' ? 'text-white' : 'text-secondary-foreground'
                                    }`}
                                >
                                    Pengeluaran
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl border py-3 ${
                                    form.type === 'income'
                                        ? 'border-success bg-success'
                                        : 'border-border bg-secondary'
                                }`}
                                onPress={() => setForm((prev) => ({ ...prev, type: 'income', category: '' }))}
                            >
                                <Ionicons
                                    name="arrow-down-circle"
                                    size={18}
                                    color={form.type === 'income' ? '#ffffff' : uiColors.success}
                                />
                                <Text
                                    className={`text-sm font-bold ${
                                        form.type === 'income' ? 'text-white' : 'text-secondary-foreground'
                                    }`}
                                >
                                    Pemasukan
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Kategori *
                        </Label>
                        <TouchableOpacity
                            className="mb-4 h-12 flex-row items-center rounded-xl border border-input bg-background px-3.5"
                            onPress={() => setShowCategoryModal(true)}
                        >
                            <Ionicons name="grid-outline" size={18} color={uiColors.primary} />
                            <Text
                                className={`ml-2.5 flex-1 text-sm font-medium ${
                                    form.category ? 'text-foreground' : 'text-muted-foreground'
                                }`}
                            >
                                {form.category || 'Pilih kategori transaksi...'}
                            </Text>
                            <Ionicons name="chevron-down" size={18} color={uiColors.subtleForeground} />
                        </TouchableOpacity>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Nominal (Rp) *
                        </Label>
                        <View className="mb-4 flex-row items-center rounded-xl border border-input bg-background px-3.5">
                            <Text className="text-sm font-bold text-muted-foreground">Rp</Text>
                            <TextInput
                                className="ml-2 h-12 flex-1 text-base font-bold text-foreground"
                                placeholder="0"
                                placeholderTextColor={uiColors.subtleForeground}
                                keyboardType="numeric"
                                value={form.amount ? parseInt(form.amount, 10).toLocaleString('id-ID') : ''}
                                onChangeText={(val) => {
                                    const clean = val.replace(/\D/g, '');
                                    setForm((prev) => ({ ...prev, amount: clean }));
                                }}
                            />
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Tanggal Transaksi *
                        </Label>
                        <TouchableOpacity
                            className="mb-4 h-12 flex-row items-center rounded-xl border border-input bg-background px-3.5"
                            onPress={() => setShowDatePicker(true)}
                        >
                            <Ionicons name="calendar-outline" size={18} color={uiColors.primary} />
                            <Text className="ml-2.5 flex-1 text-sm font-medium text-foreground">
                                {formatDate(form.transaction_date)}
                            </Text>
                            <Text className="text-xs text-muted-foreground">({form.transaction_date})</Text>
                        </TouchableOpacity>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Deskripsi / Judul *
                        </Label>
                        <Input
                            className="mb-4 bg-background"
                            placeholder="Contoh: Pembelian token listrik gedung utama"
                            value={form.description}
                            onChangeText={(desc) => setForm((prev) => ({ ...prev, description: desc }))}
                        />

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Catatan Tambahan (Opsional)
                        </Label>
                        <Input
                            className="mb-4 h-20 bg-background py-3"
                            multiline
                            textAlignVertical="top"
                            placeholder="Catatan pelengkap bila ada..."
                            value={form.notes}
                            onChangeText={(notes) => setForm((prev) => ({ ...prev, notes }))}
                        />

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Lampiran Bukti / Struk
                        </Label>
                        {newImage ? (
                            <View className="mb-6">
                                <View className="relative overflow-hidden rounded-2xl border border-border">
                                    <Image source={{ uri: newImage }} className="h-44 w-full" />
                                    <Badge className="absolute left-2.5 top-2.5">
                                        <Text>Foto Bukti Baru</Text>
                                    </Badge>
                                    <TouchableOpacity
                                        className="absolute right-2.5 top-2.5 rounded-full bg-white p-0.5"
                                        onPress={() => setNewImage(null)}
                                    >
                                        <Ionicons name="close-circle" size={26} color={uiColors.destructive} />
                                    </TouchableOpacity>
                                </View>
                                <TouchableOpacity
                                    className="mt-2.5 flex-row items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-accent py-2.5"
                                    onPress={pickImage}
                                >
                                    <Ionicons name="camera-reverse-outline" size={16} color={uiColors.primary} />
                                    <Text className="text-xs font-bold text-primary">Ganti Foto Lain</Text>
                                </TouchableOpacity>
                            </View>
                        ) : existingReceipt && !removeReceipt ? (
                            <View className="mb-6">
                                <View className="relative overflow-hidden rounded-2xl border border-border">
                                    {existingReceipt.toLowerCase().includes('.pdf') ? (
                                        <View className="h-40 items-center justify-center gap-1.5 bg-red-50">
                                            <Ionicons name="document-text" size={42} color={uiColors.destructiveDark} />
                                            <Text className="text-xs font-bold text-red-800">Dokumen Bukti (PDF)</Text>
                                        </View>
                                    ) : (
                                        <Image source={{ uri: existingReceipt }} className="h-44 w-full" />
                                    )}
                                    <Badge variant="secondary" className="absolute left-2.5 top-2.5">
                                        <Text>File Saat Ini</Text>
                                    </Badge>
                                </View>
                                <View className="mt-2.5 flex-row gap-2">
                                    <TouchableOpacity
                                        className="flex-1 flex-row items-center justify-center gap-1 rounded-xl border border-blue-200 bg-accent py-2.5"
                                        onPress={() => {
                                            if (existingReceipt.toLowerCase().includes('.pdf')) {
                                                Linking.openURL(existingReceipt).catch(() => {});
                                            } else {
                                                setPreviewModalVisible(true);
                                            }
                                        }}
                                    >
                                        <Ionicons name="eye-outline" size={16} color={uiColors.primary} />
                                        <Text className="text-xs font-bold text-primary">Lihat Penuh</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        className="flex-1 flex-row items-center justify-center gap-1 rounded-xl border border-blue-200 bg-accent py-2.5"
                                        onPress={pickImage}
                                    >
                                        <Ionicons name="cloud-upload-outline" size={16} color={uiColors.primary} />
                                        <Text className="text-xs font-bold text-primary">Ganti File</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        className="flex-row items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5"
                                        onPress={() => setRemoveReceipt(true)}
                                    >
                                        <Ionicons name="trash-outline" size={16} color={uiColors.destructive} />
                                        <Text className="text-xs font-bold text-destructive">Hapus</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ) : (
                            <View className="mb-6">
                                <TouchableOpacity
                                    className="flex-row items-center justify-center gap-2.5 rounded-2xl border border-dashed border-primary/50 bg-accent py-6"
                                    onPress={pickImage}
                                >
                                    <Ionicons name="camera-outline" size={24} color={uiColors.primary} />
                                    <Text className="text-sm font-bold text-primary">
                                        {removeReceipt ? 'Upload Foto Bukti Pengganti' : 'Pilih Foto Struk / Bukti'}
                                    </Text>
                                </TouchableOpacity>
                                {removeReceipt && existingReceipt ? (
                                    <TouchableOpacity
                                        className="mt-2 self-center"
                                        onPress={() => setRemoveReceipt(false)}
                                    >
                                        <Text className="text-xs text-muted-foreground underline">
                                            Batalkan penghapusan bukti lama
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        )}

                        <Button
                            className="h-14 overflow-hidden rounded-2xl p-0"
                            onPress={handleUpdate}
                            disabled={submitting}
                        >
                            <LinearGradient
                                colors={['#0f172a', '#1e3a8a']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                className="h-full w-full flex-row items-center justify-center gap-2"
                            >
                                {submitting ? (
                                    <ActivityIndicator color="#ffffff" />
                                ) : (
                                    <>
                                        <Ionicons name="save-outline" size={18} color="#ffffff" />
                                        <Text className="text-sm font-bold tracking-wider text-white">
                                            SIMPAN PERUBAHAN
                                        </Text>
                                    </>
                                )}
                            </LinearGradient>
                        </Button>

                        <Button
                            variant="secondary"
                            className="mt-3"
                            onPress={() => router.back()}
                            disabled={submitting}
                        >
                            <Text className="font-semibold text-secondary-foreground">Batal</Text>
                        </Button>
                    </CardContent>
                </Card>
            </ScrollView>

            <DateTimePickerModal
                isVisible={showDatePicker}
                mode="date"
                date={new Date(form.transaction_date || new Date())}
                onConfirm={handleDateConfirm}
                onCancel={() => setShowDatePicker(false)}
            />

            <Modal
                visible={showCategoryModal}
                transparent
                animationType="fade"
                onRequestClose={() => setShowCategoryModal(false)}
                statusBarTranslucent
            >
                <View className="flex-1 justify-end bg-slate-900/60">
                    <TouchableWithoutFeedback onPress={() => setShowCategoryModal(false)}>
                        <View className="absolute inset-0" />
                    </TouchableWithoutFeedback>
                    <View
                        style={{ paddingBottom: insets.bottom + 16 }}
                        className="max-h-[65%] rounded-t-3xl bg-card p-5"
                    >
                        <View className="mb-3 flex-row items-center justify-between">
                            <Text className="text-base font-bold text-foreground">
                                Pilih Kategori ({form.type === 'income' ? 'Pemasukan' : 'Pengeluaran'})
                            </Text>
                            <TouchableOpacity onPress={() => setShowCategoryModal(false)}>
                                <Ionicons name="close" size={22} color={uiColors.mutedForeground} />
                            </TouchableOpacity>
                        </View>

                        <FlatList
                            data={currentCategoryList}
                            keyExtractor={(item, index) => index.toString()}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    className="flex-row items-center justify-between border-b border-border py-3.5"
                                    onPress={() => {
                                        setForm((prev) => ({ ...prev, category: item }));
                                        setShowCategoryModal(false);
                                    }}
                                >
                                    <Text className="text-sm font-medium text-foreground">{item}</Text>
                                    {form.category === item ? (
                                        <Ionicons name="checkmark-circle" size={20} color={uiColors.success} />
                                    ) : null}
                                </TouchableOpacity>
                            )}
                            ListEmptyComponent={
                                <View className="items-center py-6">
                                    <Text className="text-sm text-muted-foreground">Tidak ada kategori default.</Text>
                                </View>
                            }
                        />
                    </View>
                </View>
            </Modal>

            <Modal
                visible={previewModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setPreviewModalVisible(false)}
                statusBarTranslucent
            >
                <Pressable
                    className="flex-1 items-center justify-center bg-black/85 p-5"
                    onPress={() => setPreviewModalVisible(false)}
                >
                    <View
                        className="w-full max-w-[480px] items-center rounded-2xl bg-card p-4"
                        onStartShouldSetResponder={() => true}
                    >
                        <View className="mb-3 w-full flex-row items-center justify-between">
                            <Text className="text-base font-bold text-foreground">Bukti Transaksi</Text>
                            <TouchableOpacity onPress={() => setPreviewModalVisible(false)}>
                                <Ionicons name="close" size={24} color={uiColors.secondaryForeground} />
                            </TouchableOpacity>
                        </View>
                        {activePreviewUri ? (
                            <Image source={{ uri: activePreviewUri }} className="h-[350px] w-full" resizeMode="contain" />
                        ) : null}
                        {activePreviewUri ? (
                            <Button
                                variant="secondary"
                                className="mt-3.5 w-full gap-1.5"
                                onPress={() => Linking.openURL(activePreviewUri).catch(() => {})}
                            >
                                <Ionicons name="open-outline" size={16} color={uiColors.secondaryForeground} />
                                <Text className="text-xs font-semibold text-secondary-foreground">
                                    Buka Ukuran Penuh di Browser
                                </Text>
                            </Button>
                        ) : null}
                    </View>
                </Pressable>
            </Modal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}
