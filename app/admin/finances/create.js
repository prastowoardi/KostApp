import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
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
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../components/GlobalAlert';
import ScreenHeader from '../../../components/ScreenHeader';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import api from '../../../helpers/api';
import { formatDate, getLocalDateString } from '../../../helpers/formatters';
import { uiColors } from '../../../lib/theme';

export default function CreateTransaction() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [loading, setLoading] = useState(false);
    const [image, setImage] = useState(null);
    const [showCategoryModal, setShowCategoryModal] = useState(false);
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [categories, setCategories] = useState({ income: [], expense: [] });

    const [form, setForm] = useState({
        type: 'expense',
        category: '',
        amount: '',
        transaction_date: getLocalDateString(),
        description: '',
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
        const fetchCategories = async () => {
            try {
                const response = await api.get('/admin/categories');
                setCategories({
                    income: response.data?.incomeCategories || [],
                    expense: response.data?.expenseCategories || [],
                });
            } catch (error) {
                console.log('Error fetch categories:', error.response?.data || error.message);
            }
        };
        fetchCategories();
    }, []);

    const pickImage = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: false,
                quality: 0.7,
            });
            if (!result.canceled && result.assets?.[0]?.uri) {
                setImage(result.assets[0].uri);
            }
        } catch (error) {
            console.log('Error pick image:', error);
            showAlert('Gagal Memilih Foto', 'Terjadi kesalahan saat memilih foto dari galeri.', 'error');
        }
    };

    const handleSave = async () => {
        const cleanAmount = parseInt(form.amount.toString().replace(/\D/g, '') || 0);

        if (!cleanAmount) {
            return showAlert('Peringatan', 'Nominal transaksi harus lebih dari 0.', 'warning');
        }
        if (!form.category) {
            return showAlert('Peringatan', 'Silakan pilih kategori transaksi.', 'warning');
        }

        setLoading(true);
        try {
            const formData = new FormData();
            formData.append('type', form.type);
            formData.append('category', form.category);
            formData.append('amount', cleanAmount.toString());
            formData.append('transaction_date', form.transaction_date);
            formData.append('description', form.description || '');

            if (image) {
                const filename = `receipt_${Date.now()}.jpg`;
                if (Platform.OS === 'web') {
                    const response = await fetch(image);
                    const blob = await response.blob();
                    formData.append('receipt_file', blob, filename);
                } else {
                    formData.append('receipt_file', {
                        uri: image,
                        name: filename,
                        type: 'image/jpeg',
                    });
                }
            }

            await api.post('/admin/finances', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            showAlert('Berhasil', 'Catatan keuangan berhasil disimpan!', 'success', () => {
                router.back();
            });
        } catch (error) {
            console.log('Error save transaction:', error.response?.data || error.message);
            const msg = error.response?.data?.message || 'Gagal menyimpan transaksi.';
            showAlert('Gagal', msg, 'error');
        } finally {
            setLoading(false);
        }
    };

    const currentCategoryList = form.type === 'income' ? categories.income : categories.expense;

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScreenHeader title="Catat Transaksi" />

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
                                onPress={() => setForm({ ...form, type: 'expense', category: '' })}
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
                                onPress={() => setForm({ ...form, type: 'income', category: '' })}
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
                                value={form.amount ? parseInt(form.amount).toLocaleString('id-ID') : ''}
                                onChangeText={(val) => {
                                    const clean = val.replace(/\D/g, '');
                                    setForm({ ...form, amount: clean });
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
                            Keterangan / Catatan
                        </Label>
                        <Input
                            className="mb-4 h-24 bg-background py-3"
                            multiline
                            textAlignVertical="top"
                            placeholder="Contoh: Pembayaran token listrik gedung A..."
                            value={form.description}
                            onChangeText={(desc) => setForm({ ...form, description: desc })}
                        />

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Lampiran Bukti / Struk (Opsional)
                        </Label>
                        {image ? (
                            <View className="relative mb-6 overflow-hidden rounded-2xl border border-border">
                                <Image source={{ uri: image }} className="h-44 w-full" />
                                <TouchableOpacity
                                    className="absolute right-2.5 top-2.5 rounded-full bg-white p-0.5"
                                    onPress={() => setImage(null)}
                                >
                                    <Ionicons name="close-circle" size={26} color={uiColors.destructive} />
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <TouchableOpacity
                                className="mb-6 flex-row items-center justify-center gap-2.5 rounded-2xl border border-dashed border-primary/50 bg-accent py-6"
                                onPress={pickImage}
                            >
                                <Ionicons name="camera-outline" size={24} color={uiColors.primary} />
                                <Text className="text-sm font-bold text-primary">Pilih Foto Struk / Bukti</Text>
                            </TouchableOpacity>
                        )}

                        <Button
                            className="h-14 overflow-hidden rounded-2xl p-0"
                            onPress={handleSave}
                            disabled={loading}
                        >
                            <LinearGradient
                                colors={['#0f172a', '#1e3a8a']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                className="h-full w-full flex-row items-center justify-center gap-2"
                            >
                                {loading ? (
                                    <ActivityIndicator color="#ffffff" />
                                ) : (
                                    <>
                                        <Ionicons name="save-outline" size={18} color="#ffffff" />
                                        <Text className="text-sm font-bold tracking-wider text-white">
                                            SIMPAN TRANSAKSI
                                        </Text>
                                    </>
                                )}
                            </LinearGradient>
                        </Button>

                        <Button
                            variant="secondary"
                            className="mt-3"
                            onPress={() => router.back()}
                            disabled={loading}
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
                onConfirm={(date) => {
                    setForm((prev) => ({ ...prev, transaction_date: getLocalDateString(date) }));
                    setShowDatePicker(false);
                }}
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
                            <Text className="text-base font-bold text-foreground">Pilih Kategori</Text>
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
                                        setForm({ ...form, category: item });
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
