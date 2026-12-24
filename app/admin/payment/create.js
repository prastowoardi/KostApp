import DateTimePickerModal from 'react-native-modal-datetime-picker';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import FetchErrorState from '../../../components/FetchErrorState';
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
import KeyboardAwareView from '../../../components/KeyboardAwareView';
import SmoothModal from '../../../components/SmoothModal';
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
import styles from '../../../styles/adminPaymentCreate.styles';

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
    const [tenantsError, setTenantsError] = useState(null);
    const [submitting, setSubmitting] = useState(false);
    const [tenantPickerVisible, setTenantPickerVisible] = useState(false);
    const [selectedTenant, setSelectedTenant] = useState(null);
    const [searchTenant, setSearchTenant] = useState('');
    const [receipt, setReceipt] = useState(null);
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [datePickerType, setDatePickerType] = useState(null); // 'payment' | 'period'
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

    const showAlert = useCallback((title, message, type = 'success', onConfirm = null) => {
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
    }, []);

    const fetchTenants = useCallback(async () => {
        try {
            setTenantsError(null);
            setFetchingTenants(true);
            const res = await api.get('/admin/tenants/active');
            setTenants(res.data?.data || res.data || []);
        } catch (e) {
            console.log('Error fetch tenants:', e.response?.data || e.message);
            if (e.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            setTenantsError(e.response?.data?.message || 'Gagal memuat daftar penghuni. Periksa koneksi Anda.');
        } finally {
            setFetchingTenants(false);
        }
    }, [router]);

    useEffect(() => {
        fetchTenants();
    }, [fetchTenants]);

    const calculateNextPeriod = (tenant) => {
        if (!tenant) return getLocalPeriodString();
        if (tenant.next_period) return tenant.next_period;

        const paidPeriods = tenant.paid_periods || [];
        if (paidPeriods.length > 0) {
            const sorted = [...paidPeriods].sort();
            const lastPaid = sorted[sorted.length - 1];
            if (lastPaid) {
                return addMonthsToPeriod(lastPaid, 1);
            }
        }

        if (tenant.entry_date) {
            return tenant.entry_date.slice(0, 7);
        }

        return getLocalPeriodString();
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

                const cleanUri = proofImage.toLowerCase();
                let fileType = 'image/jpeg';
                let fileExt = 'jpg';
                if (cleanUri.endsWith('.png')) {
                    fileType = 'image/png';
                    fileExt = 'png';
                } else if (cleanUri.endsWith('.webp')) {
                    fileType = 'image/webp';
                    fileExt = 'webp';
                }

                const filename = `receipt_${Date.now()}.${fileExt}`;
                if (Platform.OS === 'web') {
                    const response = await fetch(proofImage);
                    const blob = await response.blob();
                    formData.append('receipt_file', blob, filename);
                } else {
                    formData.append('receipt_file', {
                        uri: proofImage,
                        name: filename,
                        type: fileType,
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
                    <TouchableOpacity
                        onPress={() => router.back()}
                        style={styles.backBtn}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        activeOpacity={0.7}
                        accessibilityRole="button"
                        accessibilityLabel="Kembali"
                    >
                        <Ionicons name="chevron-back" size={24} color="white" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Catat Pembayaran</Text>
                    <View style={{ width: 40 }} />
                </View>
            </LinearGradient>

            <KeyboardAwareView style={{ flex: 1 }}>
            <ScrollView
                contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 30 }]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                {/* Form Card */}
                <View style={styles.card}>
                    {/* Tenant Selector */}
                    <Text style={styles.fieldLabel}>Pilih Penghuni Kost *</Text>
                    <TouchableOpacity
                        style={styles.pickerBox}
                        onPress={() => setTenantPickerVisible(true)}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="person-circle-outline" size={22} color="#2563eb" />
                        <View style={{ flex: 1, marginLeft: 10 }}>
                            {selectedTenant ? (
                                <>
                                    <Text style={styles.pickerTextSelected} numberOfLines={1}>
                                        {selectedTenant.name || selectedTenant.user?.name}
                                    </Text>
                                    <Text style={styles.pickerSubSelected} numberOfLines={1}>
                                        Kamar {selectedTenant.room?.room_number || '-'} • {selectedTenant.phone || '-'}
                                    </Text>
                                </>
                            ) : (
                                <Text style={styles.pickerPlaceholder}>
                                    {fetchingTenants ? 'Memuat daftar penghuni...' : 'Pilih nama penghuni / nomor kamar'}
                                </Text>
                            )}
                        </View>
                        <Ionicons name="chevron-down" size={20} color="#94a3b8" />
                    </TouchableOpacity>

                    {tenantsError && !selectedTenant ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', gap: 8 }}>
                            <Ionicons name="cloud-offline-outline" size={16} color="#b91c1c" />
                            <Text style={{ flex: 1, color: '#991b1b', fontSize: 12, fontWeight: '600' }} numberOfLines={2}>
                                {tenantsError}
                            </Text>
                            <TouchableOpacity onPress={fetchTenants} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel="Coba muat ulang daftar penghuni">
                                <Text style={{ color: '#1e3a8a', fontSize: 12, fontWeight: '700' }}>Coba Lagi</Text>
                            </TouchableOpacity>
                        </View>
                    ) : null}

                    {/* Tenant Payment Status Card */}
                    {selectedTenant ? (
                        <View style={styles.tenantPaymentStatusCard}>
                            <View style={styles.tenantPaymentStatusRow}>
                                <View style={styles.statusBadgeIcon}>
                                    <Ionicons
                                        name={selectedTenant.last_paid_period ? 'shield-checkmark' : 'information-circle'}
                                        size={18}
                                        color="#0284c7"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.tenantPaymentStatusTitle}>
                                        {selectedTenant.last_paid_period
                                            ? `Terakhir Bayar: ${formatPeriodIndo(selectedTenant.last_paid_period)}`
                                            : 'Belum Ada Riwayat Bayar'}
                                    </Text>
                                    <Text style={styles.tenantPaymentStatusDesc}>
                                        {selectedTenant.next_period
                                            ? `Pembayaran Selanjutnya: ${formatPeriodIndo(selectedTenant.next_period)}`
                                            : selectedTenant.entry_date
                                                ? `Mulai sewa sejak ${formatDate(selectedTenant.entry_date)}`
                                                : 'Mulai sewa bulan ini'}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    ) : null}

                    {/* Period & Payment Date Row */}
                    <View style={styles.row}>
                        <View style={{ flex: 1, marginRight: 8 }}>
                            <Text style={styles.fieldLabel}>Periode Bulan *</Text>
                            <TouchableOpacity
                                style={[
                                    styles.dateBox,
                                    isPeriodAlreadyPaid && { borderColor: '#fca5a5', backgroundColor: '#fff1f2' },
                                ]}
                                onPress={() => setDatePickerType('period')}
                            >
                                <Ionicons
                                    name={isPeriodAlreadyPaid ? 'alert-circle' : 'calendar-outline'}
                                    size={18}
                                    color={isPeriodAlreadyPaid ? '#e11d48' : '#2563eb'}
                                />
                                <View style={{ flex: 1 }}>
                                    <Text
                                        style={[
                                            styles.dateBoxText,
                                            isPeriodAlreadyPaid && { color: '#be123c' },
                                        ]}
                                        numberOfLines={1}
                                    >
                                        {formatPeriodIndo(form.period_month)}
                                    </Text>
                                    <Text style={styles.dateBoxSub}>({form.period_month})</Text>
                                </View>
                            </TouchableOpacity>
                        </View>

                        <View style={{ flex: 1, marginLeft: 8 }}>
                            <Text style={styles.fieldLabel}>Tanggal Bayar *</Text>
                            <TouchableOpacity
                                style={styles.dateBox}
                                onPress={() => setDatePickerType('payment')}
                            >
                                <Ionicons name="today-outline" size={18} color="#2563eb" />
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.dateBoxText} numberOfLines={1}>
                                        {formatDate(form.payment_date)}
                                    </Text>
                                    <Text style={styles.dateBoxSub}>
                                        {form.payment_time ? `${form.payment_time} WIB` : form.payment_date}
                                    </Text>
                                </View>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Period Warning Banner if already paid */}
                    {isPeriodAlreadyPaid ? (
                        <View style={styles.periodWarningCard}>
                            <View style={styles.periodWarningHeader}>
                                <Ionicons name="warning" size={17} color="#be123c" />
                                <Text style={styles.periodWarningTitle}>Periode Ini Sudah Lunas!</Text>
                            </View>
                            <Text style={styles.periodWarningText}>
                                Penghuni ini tercatat sudah membayar sewa untuk bulan{' '}
                                <Text style={{ fontWeight: '700' }}>{formatPeriodIndo(form.period_month)}</Text>.
                                {selectedTenant?.next_period ? (
                                    <> Disarankan memilih periode <Text style={{ fontWeight: '700' }}>{formatPeriodIndo(selectedTenant.next_period)}</Text>.</>
                                ) : null}
                            </Text>
                            {selectedTenant?.next_period && selectedTenant.next_period !== form.period_month ? (
                                <TouchableOpacity
                                    style={styles.periodWarningActionBtn}
                                    onPress={() => setForm((prev) => ({ ...prev, period_month: selectedTenant.next_period }))}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons name="refresh-outline" size={15} color="#ffffff" />
                                    <Text style={styles.periodWarningActionText}>
                                        Gunakan {formatPeriodIndo(selectedTenant.next_period)}
                                    </Text>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    ) : null}

                    {/* Amount */}
                    <Text style={styles.fieldLabel}>Nominal Pembayaran (Rp) *</Text>
                    <View style={styles.inputWrap}>
                        <Text style={styles.currencyPrefix}>Rp</Text>
                        <TextInput
                            style={styles.textInput}
                            placeholder="0"
                            placeholderTextColor="#64748b"
                            keyboardType="numeric"
                            value={form.amount ? parseInt(form.amount).toLocaleString('id-ID') : ''}
                            onChangeText={(val) => {
                                const raw = val.replace(/\D/g, '');
                                setForm((prev) => ({ ...prev, amount: raw }));
                            }}
                        />
                    </View>

                    {/* Late Fee */}
                    <Text style={styles.fieldLabel}>Denda / Biaya Tambahan (Opsional)</Text>
                    <View style={styles.inputWrap}>
                        <Text style={styles.currencyPrefix}>Rp</Text>
                        <TextInput
                            style={styles.textInput}
                            placeholder="0"
                            placeholderTextColor="#64748b"
                            keyboardType="numeric"
                            value={form.late_fee ? parseInt(form.late_fee).toLocaleString('id-ID') : ''}
                            onChangeText={(val) => {
                                const raw = val.replace(/\D/g, '');
                                setForm((prev) => ({ ...prev, late_fee: raw }));
                            }}
                        />
                    </View>

                    {/* Payment Method */}
                    <Text style={styles.fieldLabel}>Metode Pembayaran *</Text>
                    <View style={styles.methodRow}>
                        {PAYMENT_METHODS.map((method) => {
                            const isSelected = form.payment_method === method.key;
                            return (
                                <TouchableOpacity
                                    key={method.key}
                                    style={[
                                        styles.methodChip,
                                        isSelected && styles.methodChipSelected,
                                    ]}
                                    onPress={() => setForm((prev) => ({ ...prev, payment_method: method.key }))}
                                >
                                    <Ionicons
                                        name={method.icon}
                                        size={18}
                                        color={isSelected ? '#ffffff' : '#64748b'}
                                    />
                                    <Text
                                        style={[
                                            styles.methodChipText,
                                            isSelected && styles.methodChipTextSelected,
                                        ]}
                                    >
                                        {method.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>

                    {/* Notes */}
                    <Text style={styles.fieldLabel}>Catatan</Text>
                    <TextInput
                        style={[styles.textInputFull, { minHeight: 70 }]}
                        placeholder="Contoh: Lunas via transfer Mandiri"
                        placeholderTextColor="#64748b"
                        multiline
                        value={form.notes}
                        onChangeText={(notes) => setForm((prev) => ({ ...prev, notes }))}
                        textAlignVertical="top"
                    />

                    {/* Proof of Payment / Receipt Upload */}
                    <View style={styles.proofContainer}>
                        <Text style={styles.fieldLabel}>Bukti Pembayaran / Struk (Opsional)</Text>

                        {proofImage ? (
                            <View style={styles.proofPreviewWrap}>
                                <Image source={{ uri: proofImage }} style={styles.proofImage} resizeMode="contain" />
                                <View style={styles.proofBadge}>
                                    <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                                    <Text style={styles.proofBadgeText}>Bukti Terlampir</Text>
                                </View>
                                <TouchableOpacity
                                    style={styles.proofRemoveBtn}
                                    onPress={() => setProofImage(null)}
                                    activeOpacity={0.8}
                                >
                                    <Ionicons name="trash-outline" size={13} color="#ffffff" />
                                    <Text style={styles.proofRemoveText}>Hapus</Text>
                                </TouchableOpacity>
                            </View>
                        ) : null}

                        <View style={styles.proofActionsRow}>
                            <TouchableOpacity
                                style={styles.proofPickerBtn}
                                onPress={pickImageFromGallery}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="images-outline" size={18} color="#2563eb" />
                                <Text style={styles.proofPickerBtnText}>
                                    {proofImage ? 'Ganti dari Galeri' : 'Pilih dari Galeri'}
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.proofPickerBtn}
                                onPress={takePhotoWithCamera}
                                activeOpacity={0.7}
                            >
                                <Ionicons name="camera-outline" size={18} color="#059669" />
                                <Text style={styles.proofPickerBtnText}>
                                    {proofImage ? 'Foto Ulang' : 'Buka Kamera'}
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Submit Button */}
                    <TouchableOpacity
                        style={[styles.submitButton, submitting && { opacity: 0.8 }]}
                        onPress={handleSubmit}
                        disabled={submitting}
                        activeOpacity={0.8}
                    >
                        <LinearGradient
                            colors={['#0f172a', '#1e3a8a']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.submitGradient}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <View style={styles.submitRow}>
                                    <Ionicons name="checkmark-done" size={20} color="#ffffff" />
                                    <Text style={styles.submitText}>SIMPAN PEMBAYARAN</Text>
                                </View>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>

                    {/* Cancel Button */}
                    <TouchableOpacity
                        style={styles.cancelBtn}
                        onPress={() => router.back()}
                        disabled={submitting}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.cancelBtnText}>Batal</Text>
                    </TouchableOpacity>
                </View>

                {/* Receipt Card if Success */}
                {receipt ? (
                    <View style={styles.receiptCard}>
                        <View style={styles.receiptHeader}>
                            <Ionicons name="receipt" size={24} color="#10b981" />
                            <Text style={styles.receiptTitle}>Struk Transaksi Tersimpan</Text>
                        </View>
                        <Text style={styles.receiptInvoice}>
                            No. Invoice: #{receipt.invoice_number || receipt.invoice || receipt.id}
                        </Text>
                        <View style={styles.divider} />
                        <View style={styles.receiptRow}>
                            <Text style={styles.receiptLabel}>Penghuni:</Text>
                            <Text style={styles.receiptValue}>{selectedTenant?.name || receipt.tenant_name || '-'}</Text>
                        </View>
                        <View style={styles.receiptRow}>
                            <Text style={styles.receiptLabel}>Periode:</Text>
                            <Text style={styles.receiptValue}>{receipt.period || formatPeriodIndo(form.period_month)}</Text>
                        </View>
                        <View style={styles.receiptRow}>
                            <Text style={styles.receiptLabel}>Tanggal Bayar:</Text>
                            <Text style={styles.receiptValue}>
                                {receipt.formatted_payment_date ||
                                 formatPaymentDateTime(receipt.payment_date || form.payment_date, receipt.payment_time || form.payment_time)}
                            </Text>
                        </View>
                        <View style={styles.receiptRow}>
                            <Text style={styles.receiptLabel}>Total Bayar:</Text>
                            <Text style={[styles.receiptValue, { color: '#10b981', fontWeight: 'bold' }]}>
                                {formatRupiah(receipt.total || receipt.amount || form.amount)}
                            </Text>
                        </View>

                        {/* WhatsApp Action Button */}
                        <TouchableOpacity style={styles.cardWaBtn} onPress={handleSendWhatsApp}>
                            <Ionicons name="logo-whatsapp" size={18} color="#ffffff" />
                            <Text style={styles.cardWaBtnText}>Kirim Kwitansi via WhatsApp</Text>
                        </TouchableOpacity>

                        {/* Back to Home Button */}
                        <TouchableOpacity style={styles.cardHomeBtn} onPress={handleBackToHome}>
                            <Ionicons name="home-outline" size={18} color="#1e3a8a" />
                            <Text style={styles.cardHomeBtnText}>Kembali ke Dashboard</Text>
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.resetBtn} onPress={resetForm}>
                            <Ionicons name="add-circle-outline" size={18} color="#2563eb" />
                            <Text style={styles.resetBtnText}>Catat Transaksi Baru</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </ScrollView>
            </KeyboardAwareView>

            {/* Modal Sukses & Kwitansi */}
            <SmoothModal visible={showSuccessModal} onClose={() => setShowSuccessModal(false)} type="center" contentStyle={{ padding: 22, maxWidth: 440 }}>
                        {/* Icon & Title */}
                        <View style={styles.successIconBadge}>
                            <Ionicons name="checkmark-circle" size={48} color="#10b981" />
                        </View>
                        <Text style={styles.successModalTitle}>Pembayaran Berhasil Dicatat!</Text>
                        <Text style={styles.successModalSubtitle}>
                            Transaksi telah berhasil disimpan ke sistem kos.
                        </Text>

                        {/* Struk Rincian */}
                        <View style={styles.strukContainer}>
                            <View style={styles.strukRow}>
                                <Text style={styles.strukLabel}>No. Invoice</Text>
                                <Text style={styles.strukValBold}>
                                    #{receipt?.invoice || receipt?.payment?.invoice_number || receipt?.id || '-'}
                                </Text>
                            </View>
                            <View style={styles.strukRow}>
                                <Text style={styles.strukLabel}>Penghuni</Text>
                                <Text style={styles.strukVal}>
                                    {receipt?.tenant_name || selectedTenant?.name || selectedTenant?.user?.name || '-'}
                                </Text>
                            </View>
                            <View style={styles.strukRow}>
                                <Text style={styles.strukLabel}>Kamar</Text>
                                <Text style={styles.strukVal}>
                                    Kamar {receipt?.room_number || selectedTenant?.room?.room_number || '-'}
                                </Text>
                            </View>
                            <View style={styles.strukRow}>
                                <Text style={styles.strukLabel}>Periode</Text>
                                <Text style={styles.strukVal}>{receipt?.period || formatPeriodIndo(form.period_month)}</Text>
                            </View>
                            <View style={styles.strukRow}>
                                <Text style={styles.strukLabel}>Tanggal Bayar</Text>
                                <Text style={styles.strukVal}>
                                    {receipt?.formatted_payment_date ||
                                     formatPaymentDateTime(receipt?.payment_date || form.payment_date, receipt?.payment_time || form.payment_time)}
                                </Text>
                            </View>
                            <View style={styles.strukDivider} />
                            <View style={styles.strukRow}>
                                <Text style={[styles.strukLabel, { fontWeight: 'bold' }]}>Total Bayar</Text>
                                <Text style={styles.strukTotalVal}>
                                    {formatRupiah(receipt?.total || form.amount)}
                                </Text>
                            </View>
                            <View style={styles.strukRow}>
                                <Text style={styles.strukLabel}>Status</Text>
                                <View style={styles.lunasBadge}>
                                    <Text style={styles.lunasBadgeText}>LUNAS</Text>
                                </View>
                            </View>
                        </View>

                        {/* Tombol Selesai & Kembali ke Home */}
                        <TouchableOpacity
                            style={styles.doneButton}
                            onPress={handleBackToHome}
                            activeOpacity={0.8}
                        >
                            <LinearGradient
                                colors={['#0f172a', '#1e3a8a']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.doneGradient}
                            >
                                <Ionicons name="home-outline" size={18} color="#ffffff" />
                                <Text style={styles.doneButtonText}>Selesai & Kembali ke Dashboard</Text>
                            </LinearGradient>
                        </TouchableOpacity>

                        {/* Tombol Catat Transaksi Lain */}
                        <TouchableOpacity
                            style={styles.recordAnotherBtn}
                            onPress={handleRecordAnother}
                            activeOpacity={0.7}
                        >
                            <Ionicons name="add-circle-outline" size={16} color="#64748b" />
                            <Text style={styles.recordAnotherText}>Catat Transaksi Lain</Text>
                        </TouchableOpacity>
            </SmoothModal>

            {/* Date Picker Modal */}
            <DateTimePickerModal
                isVisible={!!datePickerType}
                mode="date"
                onConfirm={handleDateConfirm}
                onCancel={() => setDatePickerType(null)}
            />

            {/* Tenant Picker Modal */}
            <SmoothModal
                visible={tenantPickerVisible}
                onClose={() => setTenantPickerVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: insets.bottom + 20, maxHeight: '80%' }}
            >
                <View style={{ flexShrink: 1 }}>
                <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Pilih Penghuni Kost</Text>
                    <TouchableOpacity onPress={() => setTenantPickerVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Ionicons name="close" size={24} color="#64748b" />
                    </TouchableOpacity>
                </View>

                        <View style={styles.searchBar}>
                            <Ionicons name="search" size={18} color="#94a3b8" />
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Cari nama atau nomor kamar..."
                                placeholderTextColor="#64748b"
                                value={searchTenant}
                                onChangeText={setSearchTenant}
                            />
                        </View>

                        <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
                            {tenantsError && tenants.length === 0 ? (
                                <FetchErrorState
                                    title="Gagal Memuat Penghuni"
                                    message={tenantsError}
                                    onRetry={fetchTenants}
                                    retryAccessibilityLabel="Coba muat ulang daftar penghuni"
                                    style={{ paddingTop: 28, paddingBottom: 28 }}
                                />
                            ) : filteredTenants.length > 0 ? (
                                filteredTenants.map((item, idx) => (
                                    <TouchableOpacity
                                        key={idx}
                                        style={styles.tenantListItem}
                                        onPress={() => selectTenant(item)}
                                    >
                                        <View style={styles.tenantIconCircle}>
                                            <Ionicons name="bed" size={18} color="#2563eb" />
                                        </View>
                                        <View style={{ flex: 1, marginLeft: 12 }}>
                                            <Text style={styles.tenantListName}>
                                                {item.name || item.user?.name}
                                            </Text>
                                            <Text style={styles.tenantListSub}>
                                                Kamar {item.room?.room_number || '-'} • Tarif:{' '}
                                                {formatRupiah(item.room?.price || 0)}
                                            </Text>
                                            {item.next_period ? (
                                                <View style={styles.tenantListNextPeriodBadge}>
                                                    <Text style={styles.tenantListNextPeriodText}>
                                                        {item.last_paid_period
                                                            ? `Terakhir: ${formatPeriodIndo(item.last_paid_period)} → Next: ${formatPeriodIndo(item.next_period)}`
                                                            : `Periode: ${formatPeriodIndo(item.next_period)}`}
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color="#cbd5e1" />
                                    </TouchableOpacity>
                                ))
                            ) : (
                                <View style={{ padding: 30, alignItems: 'center' }}>
                                    <Text style={{ color: '#94a3b8' }}>Penghuni tidak ditemukan.</Text>
                                </View>
                            )}
                        </ScrollView>
                </View>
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
