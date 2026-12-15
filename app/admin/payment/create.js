import DateTimePickerModal from 'react-native-modal-datetime-picker';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Linking,
    Platform,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../components/GlobalAlert';
import ScreenHeader from '../../../components/ScreenHeader';
import SmoothModal from '../../../components/SmoothModal';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import { Separator } from '../../../components/ui/separator';
import api, { clearAuthSession } from '../../../helpers/api';
import {
    addMonthsToPeriod,
    formatDate,
    formatPaymentDateTime,
    formatPeriodIndo,
    formatRupiah,
    getLocalDateString,
    getLocalPeriodString,
    getLocalTimeString,
} from '../../../helpers/formatters';
import { uiColors } from '../../../lib/theme';

const PAYMENT_METHODS = [
    { key: 'cash', label: 'Tunai (Cash)', icon: 'cash-outline' },
    { key: 'transfer', label: 'Transfer Bank', icon: 'card-outline' },
    { key: 'e-wallet', label: 'E-Wallet', icon: 'wallet-outline' },
];

export default function CreatePayment() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [tenants, setTenants] = useState([]);
    const [fetchingTenants, setFetchingTenants] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [tenantPickerVisible, setTenantPickerVisible] = useState(false);
    const [selectedTenant, setSelectedTenant] = useState(null);
    const [searchTenant, setSearchTenant] = useState('');
    const [receipt, setReceipt] = useState(null);
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [datePickerType, setDatePickerType] = useState(null);
    const [proofImage, setProofImage] = useState(null);

    const [form, setForm] = useState({
        tenant_id: '',
        period_month: getLocalPeriodString(),
        payment_date: getLocalDateString(),
        payment_time: getLocalTimeString(),
        amount: '',
        late_fee: '0',
        payment_method: 'transfer',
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
                setAlertConfig((p) => ({ ...p, visible: false }));
                if (onConfirm) onConfirm();
            },
        });
    };

    const fetchTenants = useCallback(async () => {
        try {
            const res = await api.get('/admin/tenants/active');
            setTenants(res.data?.data || res.data || []);
        } catch (e) {
            console.log('Error fetch tenants:', e.response?.data || e.message);
            if (e.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            showAlert('Error', 'Gagal mengambil data penghuni kost.', 'error');
        } finally {
            setFetchingTenants(false);
        }
    }, [router]);

    useEffect(() => {
        fetchTenants();
    }, [fetchTenants]);

    const calculateNextPeriod = (tenant) => {
        if (!tenant) return new Date().toISOString().slice(0, 7);
        if (tenant.next_period) return tenant.next_period;

        const payments = (tenant.payments || []).filter((p) => p.status === 'paid');
        if (payments.length > 0) {
            const sorted = payments
                .map((p) => (p.period_month ? p.period_month.slice(0, 7) : ''))
                .filter(Boolean)
                .sort();
            const lastPaid = sorted[sorted.length - 1];
            if (lastPaid) {
                return addMonthsToPeriod(lastPaid, 1);
            }
        }

        if (tenant.entry_date) {
            return tenant.entry_date.slice(0, 7);
        }

        return new Date().toISOString().slice(0, 7);
    };

    const isPeriodAlreadyPaid = Boolean(
        selectedTenant &&
        selectedTenant.paid_periods &&
        selectedTenant.paid_periods.includes(form.period_month)
    );

    const selectTenant = (tenant) => {
        setSelectedTenant(tenant);
        const uuid = tenant.uuid || tenant.id;
        const roomPrice = tenant.room?.price ? tenant.room.price.toString() : '';
        const targetPeriod = calculateNextPeriod(tenant);

        setForm((prev) => ({
            ...prev,
            tenant_id: uuid,
            amount: roomPrice || prev.amount,
            period_month: targetPeriod || prev.period_month,
        }));
        setTenantPickerVisible(false);
    };

    const handleDateConfirm = (date) => {
        if (datePickerType === 'payment') {
            setForm((prev) => ({ ...prev, payment_date: getLocalDateString(date) }));
        } else if (datePickerType === 'period') {
            setForm((prev) => ({ ...prev, period_month: getLocalPeriodString(date) }));
        }
        setDatePickerType(null);
    };

    const pickImageFromGallery = async () => {
        try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
                return showAlert('Izin Galeri Diperlukan', 'Aplikasi memerlukan izin untuk mengakses galeri foto bukti pembayaran.', 'warning');
            }

            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                quality: 0.7,
            });

            if (!result.canceled && result.assets?.[0]?.uri) {
                setProofImage(result.assets[0].uri);
            }
        } catch (e) {
            console.log('Error pick gallery:', e);
            showAlert('Gagal Memilih Foto', 'Terjadi kesalahan saat memilih foto bukti pembayaran dari galeri.', 'error');
        }
    };

    const takePhotoWithCamera = async () => {
        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
                return showAlert('Izin Kamera Diperlukan', 'Aplikasi memerlukan izin kamera untuk memotret bukti pembayaran.', 'warning');
            }

            const result = await ImagePicker.launchCameraAsync({
                allowsEditing: true,
                quality: 0.7,
            });

            if (!result.canceled && result.assets?.[0]?.uri) {
                setProofImage(result.assets[0].uri);
            }
        } catch (e) {
            console.log('Error take camera photo:', e);
            showAlert('Gagal Memotret', 'Terjadi kesalahan saat memotret bukti pembayaran dari kamera.', 'error');
        }
    };

    const handleSubmit = async () => {
        if (!selectedTenant) {
            return showAlert('Data Belum Lengkap', 'Silakan pilih penghuni kost terlebih dahulu.', 'warning');
        }

        if (isPeriodAlreadyPaid) {
            const recPeriod = selectedTenant.next_period ? formatPeriodIndo(selectedTenant.next_period) : 'bulan berikutnya';
            return showAlert(
                'Periode Sudah Lunas',
                `Periode ${formatPeriodIndo(form.period_month)} sudah tercatat lunas untuk penghuni ${selectedTenant.name || selectedTenant.user?.name}.\n\nDisarankan memilih periode ${recPeriod}.`,
                'warning'
            );
        }

        const cleanAmount = parseInt(form.amount.toString().replace(/\D/g, '') || 0);
        if (cleanAmount <= 0) {
            return showAlert('Data Belum Lengkap', 'Nominal pembayaran harus lebih dari 0.', 'warning');
        }

        setSubmitting(true);
        try {
            const tenantId = selectedTenant.uuid || selectedTenant.id;
            const periodMonth = form.period_month + '-01';
            const cleanLateFee = parseInt(form.late_fee.toString().replace(/\D/g, '') || 0);

            let res;
            if (proofImage) {
                const formData = new FormData();
                formData.append('tenant_id', tenantId);
                formData.append('period_month', periodMonth);
                formData.append('payment_date', form.payment_date);
                formData.append('amount', cleanAmount.toString());
                formData.append('late_fee', cleanLateFee.toString());
                formData.append('payment_method', form.payment_method);
                formData.append('notes', form.notes || 'Pembayaran via Admin Mobile');

                const filename = `receipt_${Date.now()}.jpg`;
                if (Platform.OS === 'web') {
                    const response = await fetch(proofImage);
                    const blob = await response.blob();
                    formData.append('receipt_file', blob, filename);
                } else {
                    formData.append('receipt_file', {
                        uri: proofImage,
                        name: filename,
                        type: 'image/jpeg',
                    });
                }

                res = await api.post('/admin/payments/store', formData, {
                    headers: {
                        'Content-Type': 'multipart/form-data',
                    },
                });
            } else {
                const payload = {
                    tenant_id: tenantId,
                    period_month: periodMonth,
                    payment_date: form.payment_date,
                    amount: cleanAmount,
                    late_fee: cleanLateFee,
                    payment_method: form.payment_method,
                    notes: form.notes || 'Pembayaran via Admin Mobile',
                };

                res = await api.post('/admin/payments/store', payload);
            }

            const savedData = res.data?.data || res.data;
            setReceipt(savedData);
            setShowSuccessModal(true);
        } catch (e) {
            console.log('Error Store Payment:', e.response?.data || e.message);
            const msg = e.response?.data?.message || 'Gagal mencatat pembayaran.';
            showAlert('Gagal', msg, 'error');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSendWhatsApp = () => {
        const phone = receipt?.tenant_phone || selectedTenant?.phone;
        if (!phone) {
            return showAlert('Nomor Tidak Ditemukan', 'Penghuni ini belum memiliki nomor WhatsApp yang terdaftar.', 'warning');
        }

        const cleanPhone = phone.toString().replace(/\D/g, '');
        const waPhone = cleanPhone.startsWith('0') ? '62' + cleanPhone.slice(1) : cleanPhone;
        const tenantName = receipt?.tenant_name || selectedTenant?.name || selectedTenant?.user?.name || 'Kak';
        const roomNum = receipt?.room_number || selectedTenant?.room?.room_number || '-';
        const invoiceNo = receipt?.invoice || receipt?.payment?.invoice_number || receipt?.id || '-';
        const periodStr = receipt?.period || formatPeriodIndo(form.period_month);
        const totalStr = formatRupiah(receipt?.total || form.amount);
        const dateStr =
            receipt?.formatted_payment_date ||
            receipt?.payment_datetime ||
            formatPaymentDateTime(receipt?.payment_date || form.payment_date, receipt?.payment_time || form.payment_time);
        const methodMap = {
            cash: 'Tunai (Cash)',
            transfer: 'Transfer Bank',
            'e-wallet': 'E-Wallet',
        };
        const methodStr = methodMap[form.payment_method] || form.payment_method;

        const message =
            `Halo Kak *${tenantName}*! 👋\n\n` +
            `Terima kasih, pembayaran sewa kos Anda telah kami terima dan tercatat di sistem:\n\n` +
            `🧾 *BUKTI KWITANSI PEMBAYARAN*\n` +
            `━━━━━━━━━━━━━━━━━━━━\n` +
            `• *No. Invoice:* #${invoiceNo}\n` +
            `• *Penghuni:* ${tenantName}\n` +
            `• *Kamar:* No. ${roomNum}\n` +
            `• *Periode:* ${periodStr}\n` +
            `• *Tanggal Bayar:* ${dateStr}\n` +
            `• *Metode:* ${methodStr}\n` +
            `• *Total Bayar:* *${totalStr}*\n` +
            `• *Status:* *LUNAS* ✅\n` +
            `━━━━━━━━━━━━━━━━━━━━\n\n` +
            `Kwitansi ini adalah bukti pembayaran yang sah. Terima kasih atas kerjasamanya! 🙏✨`;

        Linking.openURL(`https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`).catch(() => {
            showAlert('Error', 'Gagal membuka aplikasi WhatsApp.', 'error');
        });
    };

    const handleBackToHome = () => {
        setShowSuccessModal(false);
        resetForm();
        router.replace('/admin/dashboard');
    };

    const handleRecordAnother = () => {
        setShowSuccessModal(false);
        resetForm();
    };

    const resetForm = () => {
        setSelectedTenant(null);
        setReceipt(null);
        setShowSuccessModal(false);
        setProofImage(null);
        setForm({
            tenant_id: '',
            period_month: getLocalPeriodString(),
            payment_date: getLocalDateString(),
            payment_time: getLocalTimeString(),
            amount: '',
            late_fee: '0',
            payment_method: 'transfer',
            notes: '',
        });
    };

    const filteredTenants = tenants.filter((t) => {
        const name = (t.name || t.user?.name || '').toLowerCase();
        const room = (t.room?.room_number || '').toLowerCase();
        const q = searchTenant.toLowerCase();
        return name.includes(q) || room.includes(q);
    });

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScreenHeader title="Catat Pembayaran" />

            <ScrollView
                contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                <Card className="mx-auto mb-5 w-full max-w-[680px]">
                    <CardContent className="p-5 pt-5">
                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Pilih Penghuni Kost *
                        </Label>
                        <TouchableOpacity
                            className="mb-4 flex-row items-center rounded-xl border border-input bg-background px-3.5 py-3"
                            onPress={() => setTenantPickerVisible(true)}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="person-circle-outline" size={24} color={uiColors.primary} />
                            <View className="mx-3 flex-1">
                                {selectedTenant ? (
                                    <>
                                        <Text className="text-sm font-bold text-foreground">
                                            {selectedTenant.name || selectedTenant.user?.name}
                                        </Text>
                                        <Text className="mt-0.5 text-xs text-muted-foreground">
                                            Kamar {selectedTenant.room?.room_number || '-'} • {selectedTenant.phone || '-'}
                                        </Text>
                                    </>
                                ) : (
                                    <Text className="text-sm text-muted-foreground">
                                        {fetchingTenants ? 'Memuat daftar penghuni...' : 'Pilih nama penghuni / nomor kamar'}
                                    </Text>
                                )}
                            </View>
                            <Ionicons name="chevron-down" size={20} color={uiColors.subtleForeground} />
                        </TouchableOpacity>

                        {selectedTenant ? (
                            <View className="mb-4 flex-row items-center rounded-2xl border border-sky-200 bg-sky-50 p-3.5">
                                <View className="h-9 w-9 items-center justify-center rounded-xl bg-sky-100">
                                    <Ionicons
                                        name={selectedTenant.last_paid_period ? 'shield-checkmark' : 'information-circle'}
                                        size={18}
                                        color="#0284c7"
                                    />
                                </View>
                                <View className="ml-3 flex-1">
                                    <Text className="text-xs font-bold text-sky-900">
                                        {selectedTenant.last_paid_period
                                            ? `Terakhir Bayar: ${formatPeriodIndo(selectedTenant.last_paid_period)}`
                                            : 'Belum Ada Riwayat Bayar'}
                                    </Text>
                                    <Text className="mt-0.5 text-xs text-sky-700">
                                        {selectedTenant.next_period
                                            ? `Pembayaran Selanjutnya: ${formatPeriodIndo(selectedTenant.next_period)}`
                                            : selectedTenant.entry_date
                                                ? `Mulai sewa sejak ${formatDate(selectedTenant.entry_date)}`
                                                : 'Mulai sewa bulan ini'}
                                    </Text>
                                </View>
                            </View>
                        ) : null}

                        <View className="mb-4 flex-row gap-3">
                            <View className="flex-1">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    Periode Bulan *
                                </Label>
                                <TouchableOpacity
                                    className={`flex-row items-center gap-2 rounded-xl border px-3 py-2.5 ${
                                        isPeriodAlreadyPaid
                                            ? 'border-red-300 bg-red-50'
                                            : 'border-input bg-background'
                                    }`}
                                    onPress={() => setDatePickerType('period')}
                                >
                                    <Ionicons
                                        name={isPeriodAlreadyPaid ? 'alert-circle' : 'calendar-outline'}
                                        size={18}
                                        color={isPeriodAlreadyPaid ? '#e11d48' : uiColors.primary}
                                    />
                                    <View className="flex-1">
                                        <Text
                                            className={`text-xs font-bold ${
                                                isPeriodAlreadyPaid ? 'text-rose-700' : 'text-foreground'
                                            }`}
                                            numberOfLines={1}
                                        >
                                            {formatPeriodIndo(form.period_month)}
                                        </Text>
                                        <Text className="text-[11px] text-muted-foreground">({form.period_month})</Text>
                                    </View>
                                </TouchableOpacity>
                            </View>

                            <View className="flex-1">
                                <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                    Tanggal Bayar *
                                </Label>
                                <TouchableOpacity
                                    className="flex-row items-center gap-2 rounded-xl border border-input bg-background px-3 py-2.5"
                                    onPress={() => setDatePickerType('payment')}
                                >
                                    <Ionicons name="today-outline" size={18} color={uiColors.primary} />
                                    <View className="flex-1">
                                        <Text className="text-xs font-bold text-foreground" numberOfLines={1}>
                                            {formatDate(form.payment_date)}
                                        </Text>
                                        <Text className="text-[11px] text-muted-foreground">
                                            {form.payment_time ? `${form.payment_time} WIB` : form.payment_date}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            </View>
                        </View>

                        {isPeriodAlreadyPaid ? (
                            <View className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-3.5">
                                <View className="mb-1 flex-row items-center gap-1.5">
                                    <Ionicons name="warning" size={17} color="#be123c" />
                                    <Text className="text-xs font-bold text-rose-800">Periode Ini Sudah Lunas!</Text>
                                </View>
                                <Text className="text-xs leading-5 text-rose-700">
                                    Penghuni ini tercatat sudah membayar sewa untuk bulan{' '}
                                    <Text className="font-bold">{formatPeriodIndo(form.period_month)}</Text>.
                                    {selectedTenant?.next_period ? (
                                        <> Disarankan memilih periode <Text className="font-bold">{formatPeriodIndo(selectedTenant.next_period)}</Text>.</>
                                    ) : null}
                                </Text>
                                {selectedTenant?.next_period && selectedTenant.next_period !== form.period_month ? (
                                    <TouchableOpacity
                                        className="mt-2.5 flex-row items-center justify-center gap-1.5 rounded-xl bg-rose-700 py-2"
                                        onPress={() => setForm((prev) => ({ ...prev, period_month: selectedTenant.next_period }))}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons name="refresh-outline" size={15} color="#ffffff" />
                                        <Text className="text-xs font-bold text-white">
                                            Gunakan {formatPeriodIndo(selectedTenant.next_period)}
                                        </Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        ) : null}

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Nominal Pembayaran (Rp) *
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
                                    const raw = val.replace(/\D/g, '');
                                    setForm((prev) => ({ ...prev, amount: raw }));
                                }}
                            />
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Denda / Biaya Tambahan (Opsional)
                        </Label>
                        <View className="mb-4 flex-row items-center rounded-xl border border-input bg-background px-3.5">
                            <Text className="text-sm font-bold text-muted-foreground">Rp</Text>
                            <TextInput
                                className="ml-2 h-12 flex-1 text-base font-bold text-foreground"
                                placeholder="0"
                                placeholderTextColor={uiColors.subtleForeground}
                                keyboardType="numeric"
                                value={form.late_fee ? parseInt(form.late_fee).toLocaleString('id-ID') : ''}
                                onChangeText={(val) => {
                                    const raw = val.replace(/\D/g, '');
                                    setForm((prev) => ({ ...prev, late_fee: raw }));
                                }}
                            />
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Metode Pembayaran *
                        </Label>
                        <View className="mb-4 flex-row flex-wrap gap-2">
                            {PAYMENT_METHODS.map((method) => {
                                const isSelected = form.payment_method === method.key;
                                return (
                                    <TouchableOpacity
                                        key={method.key}
                                        className={`flex-1 min-w-[100px] flex-row items-center justify-center gap-1.5 rounded-xl border py-2.5 px-2 ${
                                            isSelected
                                                ? 'border-primary bg-primary'
                                                : 'border-border bg-secondary'
                                        }`}
                                        onPress={() => setForm((prev) => ({ ...prev, payment_method: method.key }))}
                                    >
                                        <Ionicons
                                            name={method.icon}
                                            size={16}
                                            color={isSelected ? '#ffffff' : uiColors.mutedForeground}
                                        />
                                        <Text
                                            className={`text-xs font-bold ${
                                                isSelected ? 'text-white' : 'text-secondary-foreground'
                                            }`}
                                            numberOfLines={1}
                                        >
                                            {method.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                            Catatan
                        </Label>
                        <Input
                            className="mb-4 min-h-[75px] bg-background py-3"
                            placeholder="Contoh: Lunas via transfer Mandiri"
                            multiline
                            value={form.notes}
                            onChangeText={(notes) => setForm((prev) => ({ ...prev, notes }))}
                            textAlignVertical="top"
                        />

                        <View className="mb-6">
                            <Label className="mb-2 text-xs font-bold uppercase tracking-wider text-secondary-foreground">
                                Bukti Pembayaran / Struk (Opsional)
                            </Label>

                            {proofImage ? (
                                <View className="relative mb-3 h-48 overflow-hidden rounded-2xl border border-border bg-secondary">
                                    <Image source={{ uri: proofImage }} className="h-full w-full" resizeMode="contain" />
                                    <Badge variant="softSuccess" className="absolute left-3 top-3 gap-1">
                                        <Ionicons name="checkmark-circle" size={14} color={uiColors.success} />
                                        <Text>Bukti Terlampir</Text>
                                    </Badge>
                                    <TouchableOpacity
                                        className="absolute right-3 top-3 flex-row items-center gap-1 rounded-xl bg-destructive px-2.5 py-1.5"
                                        onPress={() => setProofImage(null)}
                                        activeOpacity={0.8}
                                    >
                                        <Ionicons name="trash-outline" size={13} color="#ffffff" />
                                        <Text className="text-[11px] font-bold text-white">Hapus</Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            <View className="flex-row gap-2.5">
                                <TouchableOpacity
                                    className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-blue-200 bg-accent py-3"
                                    onPress={pickImageFromGallery}
                                    activeOpacity={0.7}
                                >
                                    <Ionicons name="images-outline" size={18} color={uiColors.primary} />
                                    <Text className="text-xs font-bold text-primary">
                                        {proofImage ? 'Ganti Galeri' : 'Pilih dari Galeri'}
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    className="flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-3"
                                    onPress={takePhotoWithCamera}
                                    activeOpacity={0.7}
                                >
                                    <Ionicons name="camera-outline" size={18} color={uiColors.successDark} />
                                    <Text className="text-xs font-bold text-emerald-700">
                                        {proofImage ? 'Foto Ulang' : 'Buka Kamera'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </View>

                        <Button
                            className="h-14 overflow-hidden rounded-2xl p-0"
                            onPress={handleSubmit}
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
                                        <Ionicons name="checkmark-done" size={20} color="#ffffff" />
                                        <Text className="text-sm font-bold tracking-wider text-white">
                                            SIMPAN PEMBAYARAN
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

                {receipt ? (
                    <Card className="mx-auto w-full max-w-[680px] border-emerald-200">
                        <CardContent className="p-5 pt-5">
                            <View className="flex-row items-center gap-2">
                                <Ionicons name="receipt" size={24} color={uiColors.success} />
                                <Text className="text-base font-bold text-foreground">Struk Transaksi Tersimpan</Text>
                            </View>
                            <Text className="mt-1 text-xs font-semibold text-muted-foreground">
                                No. Invoice: #{receipt.invoice_number || receipt.invoice || receipt.id}
                            </Text>
                            <Separator className="my-3.5" />

                            <ReceiptRow label="Penghuni:" value={selectedTenant?.name || receipt.tenant_name || '-'} />
                            <ReceiptRow label="Periode:" value={receipt.period || formatPeriodIndo(form.period_month)} />
                            <ReceiptRow
                                label="Tanggal Bayar:"
                                value={
                                    receipt.formatted_payment_date ||
                                    formatPaymentDateTime(
                                        receipt.payment_date || form.payment_date,
                                        receipt.payment_time || form.payment_time
                                    )
                                }
                            />
                            <View className="mb-4 flex-row items-center justify-between">
                                <Text className="text-xs font-medium text-muted-foreground">Total Bayar:</Text>
                                <Text className="text-base font-extrabold text-success">
                                    {formatRupiah(receipt.total || receipt.amount || form.amount)}
                                </Text>
                            </View>

                            <Button className="mb-2.5 gap-2 bg-[#16a34a]" onPress={handleSendWhatsApp}>
                                <Ionicons name="logo-whatsapp" size={18} color="#ffffff" />
                                <Text className="text-xs font-bold text-white">Kirim Kwitansi via WhatsApp</Text>
                            </Button>

                            <Button variant="secondary" className="mb-2.5 gap-2" onPress={handleBackToHome}>
                                <Ionicons name="home-outline" size={18} color={uiColors.navyRoyal} />
                                <Text className="text-xs font-bold text-navy-royal">Kembali ke Dashboard</Text>
                            </Button>

                            <Button variant="outline" className="gap-2" onPress={resetForm}>
                                <Ionicons name="add-circle-outline" size={18} color={uiColors.primary} />
                                <Text className="text-xs font-bold text-primary">Catat Transaksi Baru</Text>
                            </Button>
                        </CardContent>
                    </Card>
                ) : null}
            </ScrollView>

            <SmoothModal visible={showSuccessModal} onClose={() => setShowSuccessModal(false)} type="center" contentStyle={{ padding: 22, maxWidth: 440 }}>
                <View className="items-center">
                    <View className="mb-3 h-16 w-16 items-center justify-center rounded-full bg-emerald-50">
                        <Ionicons name="checkmark-circle" size={44} color={uiColors.success} />
                    </View>
                    <Text className="text-center text-lg font-bold text-foreground">
                        Pembayaran Berhasil Dicatat!
                    </Text>
                    <Text className="mb-4 mt-1 text-center text-xs text-muted-foreground">
                        Transaksi telah berhasil disimpan ke sistem kos.
                    </Text>

                    <View className="mb-4 w-full rounded-2xl border border-border bg-secondary/40 p-4">
                        <ReceiptRow label="No. Invoice" value={`#${receipt?.invoice || receipt?.payment?.invoice_number || receipt?.id || '-'}`} bold />
                        <ReceiptRow label="Penghuni" value={receipt?.tenant_name || selectedTenant?.name || selectedTenant?.user?.name || '-'} />
                        <ReceiptRow label="Kamar" value={`Kamar ${receipt?.room_number || selectedTenant?.room?.room_number || '-'}`} />
                        <ReceiptRow label="Periode" value={receipt?.period || formatPeriodIndo(form.period_month)} />
                        <ReceiptRow
                            label="Tanggal Bayar"
                            value={
                                receipt?.formatted_payment_date ||
                                formatPaymentDateTime(
                                    receipt?.payment_date || form.payment_date,
                                    receipt?.payment_time || form.payment_time
                                )
                            }
                        />
                        <Separator className="my-2.5" />
                        <View className="mb-2 flex-row items-center justify-between">
                            <Text className="text-xs font-bold text-foreground">Total Bayar</Text>
                            <Text className="text-base font-extrabold text-success">
                                {formatRupiah(receipt?.total || form.amount)}
                            </Text>
                        </View>
                        <View className="flex-row items-center justify-between">
                            <Text className="text-xs text-muted-foreground">Status</Text>
                            <Badge variant="softSuccess" className="px-2.5 py-0.5">
                                <Text className="text-[10px]">LUNAS</Text>
                            </Badge>
                        </View>
                    </View>

                    <Button
                        className="mb-2.5 w-full overflow-hidden rounded-xl p-0"
                        onPress={handleBackToHome}
                    >
                        <LinearGradient
                            colors={['#0f172a', '#1e3a8a']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            className="h-full w-full flex-row items-center justify-center gap-2"
                        >
                            <Ionicons name="home-outline" size={18} color="#ffffff" />
                            <Text className="text-xs font-bold text-white">Selesai & Kembali ke Dashboard</Text>
                        </LinearGradient>
                    </Button>

                    <TouchableOpacity
                        className="flex-row items-center justify-center gap-1.5 py-2"
                        onPress={handleRecordAnother}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="add-circle-outline" size={16} color={uiColors.mutedForeground} />
                        <Text className="text-xs font-semibold text-muted-foreground">Catat Transaksi Lain</Text>
                    </TouchableOpacity>
                </View>
            </SmoothModal>

            <DateTimePickerModal
                isVisible={!!datePickerType}
                mode="date"
                onConfirm={handleDateConfirm}
                onCancel={() => setDatePickerType(null)}
            />

            <SmoothModal
                visible={tenantPickerVisible}
                onClose={() => setTenantPickerVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: insets.bottom + 20 }}
            >
                <View className="mb-3 flex-row items-center justify-between pt-2">
                    <Text className="text-lg font-bold text-foreground">Pilih Penghuni Kost</Text>
                    <TouchableOpacity onPress={() => setTenantPickerVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Ionicons name="close" size={24} color={uiColors.mutedForeground} />
                    </TouchableOpacity>
                </View>

                <View className="mb-3 flex-row items-center rounded-xl border border-input bg-background px-3">
                    <Ionicons name="search" size={18} color={uiColors.subtleForeground} />
                    <TextInput
                        className="ml-2 h-11 flex-1 text-sm text-foreground"
                        placeholder="Cari nama atau nomor kamar..."
                        placeholderTextColor={uiColors.subtleForeground}
                        value={searchTenant}
                        onChangeText={setSearchTenant}
                    />
                </View>

                <ScrollView style={{ maxHeight: 350 }}>
                    {filteredTenants.length > 0 ? (
                        filteredTenants.map((item, idx) => (
                            <TouchableOpacity
                                key={idx}
                                className="flex-row items-center border-b border-border py-3"
                                onPress={() => selectTenant(item)}
                            >
                                <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
                                    <Ionicons name="bed" size={18} color={uiColors.primary} />
                                </View>
                                <View className="mx-3 flex-1">
                                    <Text className="text-sm font-bold text-foreground">
                                        {item.name || item.user?.name}
                                    </Text>
                                    <Text className="mt-0.5 text-xs text-muted-foreground">
                                        Kamar {item.room?.room_number || '-'} • Tarif: {formatRupiah(item.room?.price || 0)}
                                    </Text>
                                    {item.next_period ? (
                                        <Badge variant="softPrimary" className="mt-1.5 self-start px-2 py-0.5">
                                            <Text className="text-[10px]">
                                                {item.last_paid_period
                                                    ? `Terakhir: ${formatPeriodIndo(item.last_paid_period)} → Next: ${formatPeriodIndo(item.next_period)}`
                                                    : `Periode: ${formatPeriodIndo(item.next_period)}`}
                                            </Text>
                                        </Badge>
                                    ) : null}
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={uiColors.input} />
                            </TouchableOpacity>
                        ))
                    ) : (
                        <View className="items-center py-8">
                            <Text className="text-sm text-muted-foreground">Penghuni tidak ditemukan.</Text>
                        </View>
                    )}
                </ScrollView>
            </SmoothModal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onClose={() => setAlertConfig((p) => ({ ...p, visible: false }))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}

const ReceiptRow = ({ label, value, bold = false }) => (
    <View className="mb-2 flex-row items-center justify-between gap-4">
        <Text className="text-xs text-muted-foreground">{label}</Text>
        <Text className={`flex-1 text-right text-xs ${bold ? 'font-bold text-foreground' : 'font-semibold text-foreground'}`}>
            {value}
        </Text>
    </View>
);
