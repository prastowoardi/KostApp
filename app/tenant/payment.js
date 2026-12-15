import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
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
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Separator } from '../../components/ui/separator';
import api, { clearAuthSession } from '../../helpers/api';
import { formatMonthYear, formatRupiah } from '../../helpers/formatters';
import { uiColors } from '../../lib/theme';

const BANK_ACCOUNTS = [
    {
        id: 'jago',
        bankName: 'Bank Jago',
        accountNumber: '108528656318',
        displayNumber: '108-528-656-318',
        accountHolder: 'Prastowo Ardi Widigdo',
        badgeColor: '#ea580c',
        badgeBg: '#fff7ed',
        logo: require('../../assets/images/banks/jago.png'),
    },
];

export default function PaymentScreen() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [image, setImage] = useState(null);
    const [loading, setLoading] = useState(false);
    const [billData, setBillData] = useState(null);
    const [copiedBankId, setCopiedBankId] = useState(null);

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

    const fetchBillDetail = useCallback(async () => {
        try {
            const response = await api.get('/me');
            setBillData(response.data);
        } catch (error) {
            console.log('Error Fetch Bill Detail:', error.message);
            if (error.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
            }
        }
    }, [router]);

    useEffect(() => {
        fetchBillDetail();
    }, [fetchBillDetail]);

    const pickImageFromGallery = async () => {
        try {
            if (Platform.OS !== 'web') {
                try {
                    await ImagePicker.requestMediaLibraryPermissionsAsync();
                } catch (permErr) {
                    console.log('Permission request note:', permErr);
                }
            }

            // Call without options map so Android R8 RecordTypeConverter doesn't fail on stripped fields
            const result = await ImagePicker.launchImageLibraryAsync();

            if (!result.canceled && result.assets?.[0]?.uri) {
                setImage(result.assets[0].uri);
            }
        } catch (error) {
            console.log('Error pick gallery:', error);
            showAlert(
                'Gagal Memilih Foto',
                'Terjadi kesalahan saat membuka galeri foto: ' + (error?.message || 'Silakan coba lagi.'),
                'error'
            );
        }
    };

    const takePhotoFromCamera = async () => {
        try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
                return showAlert(
                    'Izin Kamera Diperlukan',
                    'Aplikasi memerlukan izin kamera untuk memotret bukti transfer pembayaran.',
                    'warning'
                );
            }

            // Call without options map to use native defaults safely
            const result = await ImagePicker.launchCameraAsync();

            if (!result.canceled && result.assets?.[0]?.uri) {
                setImage(result.assets[0].uri);
            }
        } catch (error) {
            console.log('Error take camera:', error);
            showAlert(
                'Gagal Memotret',
                'Terjadi kesalahan saat membuka kamera: ' + (error?.message || 'Silakan coba lagi.'),
                'error'
            );
        }
    };

    const submitPayment = async () => {
        if (!image) {
            return showAlert('Perhatian', 'Silakan pilih foto bukti transfer terlebih dahulu.', 'warning');
        }

        setLoading(true);
        try {
            const formData = new FormData();
            const cleanUri = image.toLowerCase();
            let fileType = 'image/jpeg';
            let fileExt = 'jpg';

            if (cleanUri.endsWith('.png')) {
                fileType = 'image/png';
                fileExt = 'png';
            } else if (cleanUri.endsWith('.webp')) {
                fileType = 'image/webp';
                fileExt = 'webp';
            } else if (cleanUri.endsWith('.heic')) {
                fileType = 'image/heic';
                fileExt = 'heic';
            }

            const filename = `proof_${Date.now()}.${fileExt}`;

            if (Platform.OS === 'web') {
                const response = await fetch(image);
                const blob = await response.blob();
                formData.append('proof_image', blob, filename);
            } else {
                formData.append('proof_image', {
                    uri: image,
                    name: filename,
                    type: fileType,
                });
            }

            await api.post('/payments/upload', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                },
            });

            showAlert('Berhasil', 'Bukti transfer berhasil diunggah! Pengelola akan segera memverifikasinya.', 'success', () => {
                router.back();
            });
        } catch (e) {
            console.log('Error Upload Payment:', e.response?.data || e.message);
            const errorMsg =
                e.response?.data?.errors?.proof_image?.[0] ||
                e.response?.data?.message ||
                'Gagal mengunggah gambar bukti transfer.';
            showAlert('Gagal', errorMsg, 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleCopyAccount = async (bank) => {
        try {
            await Clipboard.setStringAsync(bank.accountNumber);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            setCopiedBankId(bank.id);
            setTimeout(() => {
                setCopiedBankId(null);
            }, 2500);
        } catch {
            showAlert(
                `Nomor Rekening ${bank.bankName}`,
                `No. Rek: ${bank.accountNumber}\na/n ${bank.accountHolder}\n\nSilakan transfer sesuai nominal tagihan sewa.`,
                'info'
            );
        }
    };

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <ScreenHeader title="Konfirmasi Bayar" />

            <ScrollView
                contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
                showsVerticalScrollIndicator={false}
            >
                <Card className="mx-auto mb-5 w-full max-w-[680px]">
                    <CardContent className="p-5 pt-5">
                        <Text className="mb-3.5 text-base font-bold text-foreground">Detail Tagihan Sewa</Text>

                        <View className="mb-2 flex-row items-center justify-between">
                            <Text className="text-sm text-muted-foreground">Periode Bulan</Text>
                            <Text className="text-sm font-semibold text-foreground">{formatMonthYear(new Date())}</Text>
                        </View>

                        <View className="flex-row items-center justify-between">
                            <Text className="text-sm text-muted-foreground">Total Tagihan</Text>
                            <Text className="text-base font-bold text-success">
                                {formatRupiah(billData?.bill_amount || 0)}
                            </Text>
                        </View>

                        <Separator className="my-4" />

                        <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Pilihan Rekening Tujuan Transfer:
                        </Text>

                        {BANK_ACCOUNTS.map((bank) => {
                            const isCopied = copiedBankId === bank.id;
                            return (
                                <View
                                    key={bank.id}
                                    className="rounded-2xl border border-border bg-secondary/40 p-4"
                                >
                                    <View className="mb-3 flex-row items-center justify-between">
                                        <View className="h-9 w-24 items-start justify-center">
                                            <Image source={bank.logo} className="h-8 w-20" resizeMode="contain" />
                                        </View>
                                        <View
                                            style={{ backgroundColor: bank.badgeBg }}
                                            className="rounded-full px-3 py-1"
                                        >
                                            <Text style={{ color: bank.badgeColor }} className="text-xs font-bold">
                                                {bank.bankName}
                                            </Text>
                                        </View>
                                    </View>

                                    <View className="flex-row items-center justify-between">
                                        <View className="flex-1 pr-2">
                                            <Text className="text-[11px] font-medium text-muted-foreground">
                                                Nomor Rekening
                                            </Text>
                                            <Text
                                                style={{ color: bank.badgeColor }}
                                                className="mt-0.5 text-lg font-extrabold tracking-wide"
                                            >
                                                {bank.displayNumber}
                                            </Text>
                                            <Text className="mt-0.5 text-xs text-secondary-foreground">
                                                a/n {bank.accountHolder}
                                            </Text>
                                        </View>

                                        <TouchableOpacity
                                            style={{
                                                backgroundColor: isCopied ? uiColors.successSoft : bank.badgeBg,
                                                borderColor: isCopied ? uiColors.success : bank.badgeColor + '30',
                                            }}
                                            className="flex-row items-center gap-1.5 rounded-xl border px-3.5 py-2"
                                            onPress={() => handleCopyAccount(bank)}
                                            activeOpacity={0.7}
                                        >
                                            <Ionicons
                                                name={isCopied ? 'checkmark-circle' : 'copy-outline'}
                                                size={15}
                                                color={isCopied ? uiColors.success : bank.badgeColor}
                                            />
                                            <Text
                                                style={{ color: isCopied ? uiColors.success : bank.badgeColor }}
                                                className="text-xs font-bold"
                                            >
                                                {isCopied ? 'Tersalin!' : 'Salin'}
                                            </Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        })}
                    </CardContent>
                </Card>

                <View className="mx-auto w-full max-w-[680px]">
                    <Text className="mb-3 text-base font-bold text-foreground">Unggah Bukti Transfer</Text>

                    {image ? (
                        <Card className="mb-5">
                            <CardContent className="p-4 pt-4">
                                <View className="relative h-64 overflow-hidden rounded-2xl bg-secondary">
                                    <Image source={{ uri: image }} className="h-full w-full" resizeMode="contain" />
                                    <Badge variant="softSuccess" className="absolute right-3 top-3 gap-1">
                                        <Ionicons name="checkmark-circle" size={14} color={uiColors.success} />
                                        <Text>Bukti Siap Dikirim</Text>
                                    </Badge>
                                </View>

                                <View className="mt-3.5 flex-row gap-2">
                                    <TouchableOpacity
                                        className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5"
                                        onPress={takePhotoFromCamera}
                                        activeOpacity={0.7}
                                    >
                                        <Ionicons name="camera-outline" size={16} color={uiColors.successDark} />
                                        <Text className="text-xs font-bold text-emerald-700">Foto Ulang</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-accent py-2.5"
                                        onPress={pickImageFromGallery}
                                        activeOpacity={0.7}
                                    >
                                        <Ionicons name="images-outline" size={16} color={uiColors.primary} />
                                        <Text className="text-xs font-bold text-primary">Ganti Galeri</Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        className="flex-row items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5"
                                        onPress={() => setImage(null)}
                                        activeOpacity={0.7}
                                    >
                                        <Ionicons name="trash-outline" size={16} color={uiColors.destructive} />
                                        <Text className="text-xs font-bold text-destructive">Hapus</Text>
                                    </TouchableOpacity>
                                </View>
                            </CardContent>
                        </Card>
                    ) : (
                        <View className="mb-5 gap-3">
                            <Card asChild>
                                <TouchableOpacity
                                    onPress={takePhotoFromCamera}
                                    disabled={loading}
                                    activeOpacity={0.75}
                                >
                                    <CardContent className="flex-row items-center p-4 pt-4">
                                        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50">
                                            <Ionicons name="camera" size={26} color={uiColors.successDark} />
                                        </View>
                                        <View className="mx-3 flex-1">
                                            <View className="flex-row items-center gap-2">
                                                <Text className="text-sm font-bold text-foreground">Buka Kamera</Text>
                                                <Badge variant="softSuccess" className="px-2 py-0.5">
                                                    <Text className="text-[10px]">Foto Langsung</Text>
                                                </Badge>
                                            </View>
                                            <Text className="mt-1 text-xs leading-4 text-muted-foreground">
                                                Potret fisik struk ATM, teller bank, atau nota pembayaran
                                            </Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={uiColors.subtleForeground} />
                                    </CardContent>
                                </TouchableOpacity>
                            </Card>

                            <Card asChild>
                                <TouchableOpacity
                                    onPress={pickImageFromGallery}
                                    disabled={loading}
                                    activeOpacity={0.75}
                                >
                                    <CardContent className="flex-row items-center p-4 pt-4">
                                        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-accent">
                                            <Ionicons name="images" size={26} color={uiColors.primary} />
                                        </View>
                                        <View className="mx-3 flex-1">
                                            <View className="flex-row items-center gap-2">
                                                <Text className="text-sm font-bold text-foreground">Pilih dari Galeri</Text>
                                                <Badge variant="softPrimary" className="px-2 py-0.5">
                                                    <Text className="text-[10px]">Screenshot / File</Text>
                                                </Badge>
                                            </View>
                                            <Text className="mt-1 text-xs leading-4 text-muted-foreground">
                                                Unggah screenshot bukti transfer m-banking atau e-wallet
                                            </Text>
                                        </View>
                                        <Ionicons name="chevron-forward" size={18} color={uiColors.subtleForeground} />
                                    </CardContent>
                                </TouchableOpacity>
                            </Card>

                            <View className="flex-row items-start gap-2.5 rounded-2xl border border-blue-200 bg-accent p-3.5">
                                <Ionicons name="information-circle" size={18} color={uiColors.primary} />
                                <Text className="flex-1 text-xs leading-4 text-accent-foreground">
                                    Format didukung: JPG, PNG, WEBP (maks. 5MB). Pastikan tanggal & nominal transfer terlihat jelas.
                                </Text>
                            </View>
                        </View>
                    )}

                    <Button
                        className="h-14 overflow-hidden rounded-2xl p-0"
                        onPress={submitPayment}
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
                                    <Ionicons name="checkmark-circle" size={20} color="#ffffff" />
                                    <Text className="text-sm font-bold tracking-wider text-white">
                                        KIRIM BUKTI PEMBAYARAN
                                    </Text>
                                </>
                            )}
                        </LinearGradient>
                    </Button>
                </View>
            </ScrollView>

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
