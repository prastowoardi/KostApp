import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    Modal,
    ScrollView,
    StatusBar,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../components/GlobalAlert';
import LoadingScreen from '../../../components/LoadingScreen';
import ScreenHeader from '../../../components/ScreenHeader';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Separator } from '../../../components/ui/separator';
import api, { clearAuthSession } from '../../../helpers/api';
import {
    formatDate,
    getFallbackStorageUrl,
    getStorageUrl,
} from '../../../helpers/formatters';
import { uiColors } from '../../../lib/theme';

const STATUS_OPTIONS = [
    { key: 'open', label: 'Baru (Open)', variant: 'softPrimary' },
    { key: 'in_progress', label: 'Diproses', variant: 'softWarning' },
    { key: 'resolved', label: 'Selesai', variant: 'softSuccess' },
    { key: 'closed', label: 'Ditutup', variant: 'muted' },
];

export default function AdminComplaintDetail() {
    const insets = useSafeAreaInsets();
    const { id } = useLocalSearchParams();
    const complaintId = Array.isArray(id) ? id[0] : id;
    const router = useRouter();

    const [complaint, setComplaint] = useState(null);
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);
    const [adminResponse, setAdminResponse] = useState('');
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedImg, setSelectedImg] = useState(null);
    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'success',
        onConfirm: () => {},
        onClose: null,
    });

    const showAlert = useCallback((title, message, type = 'success', afterAck = null) => {
        const closeAndAck = () => {
            setAlertConfig((prev) => ({ ...prev, visible: false }));
            if (afterAck) afterAck();
        };
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
            onConfirm: closeAndAck,
            onClose: closeAndAck,
        });
    }, []);

    const fetchDetail = useCallback(async () => {
        if (!complaintId || complaintId === 'undefined') {
            setLoading(false);
            return;
        }
        try {
            const res = await api.get(`/admin/complaints/${complaintId}`);
            if (res.data?.data) {
                setComplaint(res.data.data);
                setAdminResponse(res.data.data.response || '');
            }
        } catch (e) {
            console.log('Error fetch complaint detail:', e.response?.data || e.message);
            if (e.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            showAlert('Error', e.response?.data?.message || 'Gagal memuat detail laporan.', 'error');
        } finally {
            setLoading(false);
        }
    }, [complaintId, router, showAlert]);

    useEffect(() => {
        fetchDetail();
    }, [fetchDetail]);

    const handleUpdate = async (newStatus) => {
        setUpdating(true);
        try {
            await api.post(`/admin/complaints/${complaintId}/respond`, {
                status: newStatus,
                response: adminResponse,
            });

            await fetchDetail();
            showAlert('Berhasil', 'Status laporan telah diperbarui.', 'success');
        } catch (e) {
            console.log('Update Complaint Error:', e.response?.data || e.message);
            if (e.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
                return;
            }
            showAlert('Gagal', e.response?.data?.message || 'Gagal memperbarui laporan.', 'error');
        } finally {
            setUpdating(false);
        }
    };

    if (loading) {
        return <LoadingScreen title="Detail Komplain" message="Memuat detail laporan..." icon="chatbubble-outline" />;
    }

    if (!complaint) {
        return (
            <View className="flex-1 items-center justify-center bg-background p-6">
                <Ionicons name="document-text-outline" size={50} color={uiColors.subtleForeground} />
                <Text className="mt-3 text-base font-bold text-foreground">Data laporan tidak ditemukan.</Text>
                <Button className="mt-5 px-6" onPress={() => router.back()}>
                    <Text className="font-bold text-white">Kembali</Text>
                </Button>
            </View>
        );
    }

    const currentStatusConfig =
        STATUS_OPTIONS.find((s) => s.key === complaint.status) || STATUS_OPTIONS[0];

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <Modal
                visible={modalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setModalVisible(false)}
                statusBarTranslucent
            >
                <View className="flex-1 items-center justify-center bg-black/95 p-4">
                    <TouchableWithoutFeedback onPress={() => setModalVisible(false)}>
                        <View className="absolute inset-0" />
                    </TouchableWithoutFeedback>
                    <TouchableOpacity
                        style={{ top: insets.top + 16 }}
                        className="absolute right-5 z-10"
                        onPress={() => setModalVisible(false)}
                        hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="close-circle" size={40} color="#ffffff" />
                    </TouchableOpacity>
                    {selectedImg ? (
                        <Image source={{ uri: selectedImg }} className="h-[80%] w-full" resizeMode="contain" />
                    ) : null}
                </View>
            </Modal>

            <ScreenHeader title="Detail Komplain" />

            <ScrollView
                contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
                showsVerticalScrollIndicator={false}
            >
                <Card className="mx-auto mb-4 w-full max-w-[680px]">
                    <CardContent className="flex-row items-center p-4 pt-4">
                        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-accent">
                            <Ionicons name="person" size={22} color={uiColors.primary} />
                        </View>
                        <View className="mx-3 flex-1">
                            <Text className="text-sm font-bold text-foreground">
                                {complaint.tenant?.user?.name || complaint.tenant?.name || 'Penghuni'}
                            </Text>
                            <Text className="mt-0.5 text-xs text-muted-foreground">
                                Kamar {complaint.room?.room_number || '-'} • Dilaporkan {formatDate(complaint.created_at, true)}
                            </Text>
                        </View>
                        <Badge variant={currentStatusConfig.variant}>
                            <Text>{currentStatusConfig.label}</Text>
                        </Badge>
                    </CardContent>
                </Card>

                <Card className="mx-auto mb-4 w-full max-w-[680px]">
                    <CardContent className="p-5 pt-5">
                        <View className="mb-3 flex-row flex-wrap items-center gap-2">
                            <Badge variant="softPrimary">
                                <Text>{complaint.category ? complaint.category.toUpperCase() : 'UMUM'}</Text>
                            </Badge>
                            {complaint.priority ? (
                                <Badge
                                    variant={
                                        complaint.priority === 'high'
                                            ? 'softDestructive'
                                            : complaint.priority === 'medium'
                                            ? 'softWarning'
                                            : 'softSuccess'
                                    }
                                >
                                    <Text>Prioritas: {complaint.priority.toUpperCase()}</Text>
                                </Badge>
                            ) : null}
                        </View>

                        <Text className="text-lg font-bold text-foreground">{complaint.title}</Text>
                        <Text className="mt-1.5 text-sm leading-6 text-secondary-foreground">
                            {complaint.description}
                        </Text>

                        <Separator className="my-4" />

                        <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Foto Lampiran
                        </Text>
                        <View className="flex-row flex-wrap gap-3">
                            {complaint.images && complaint.images.length > 0 ? (
                                complaint.images.map((img, index) => (
                                    <ComplaintThumb
                                        key={index}
                                        img={img}
                                        onZoom={(uri) => {
                                            setSelectedImg(uri);
                                            setModalVisible(true);
                                        }}
                                    />
                                ))
                            ) : (
                                <View className="w-full items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/50 py-6">
                                    <Ionicons name="images-outline" size={24} color={uiColors.subtleForeground} />
                                    <Text className="mt-1 text-xs text-muted-foreground">Tidak ada foto lampiran</Text>
                                </View>
                            )}
                        </View>
                    </CardContent>
                </Card>

                <Card className="mx-auto w-full max-w-[680px]">
                    <CardContent className="p-5 pt-5">
                        <Text className="mb-3 text-base font-bold text-foreground">
                            Tanggapan & Solusi Pengelola
                        </Text>
                        <Input
                            className="mb-4 min-h-[100px] bg-background py-3"
                            placeholder="Tuliskan respon atau solusi yang diambil..."
                            multiline
                            numberOfLines={4}
                            value={adminResponse}
                            onChangeText={setAdminResponse}
                            textAlignVertical="top"
                        />

                        <Text className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Ubah Status Laporan:
                        </Text>
                        <View className="flex-row flex-wrap gap-2">
                            <TouchableOpacity
                                className="flex-1 min-w-[100px] flex-row items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-accent py-2.5 px-3"
                                onPress={() => handleUpdate('in_progress')}
                                disabled={updating}
                            >
                                <Ionicons name="time-outline" size={16} color={uiColors.primary} />
                                <Text className="text-xs font-bold text-primary">Diproses</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="flex-1 min-w-[100px] flex-row items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 px-3"
                                onPress={() => handleUpdate('resolved')}
                                disabled={updating}
                            >
                                <Ionicons name="checkmark-circle-outline" size={16} color={uiColors.successDark} />
                                <Text className="text-xs font-bold text-emerald-700">Selesaikan</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                className="flex-1 min-w-[90px] flex-row items-center justify-center gap-1.5 rounded-xl border border-border bg-secondary py-2.5 px-3"
                                onPress={() => handleUpdate('closed')}
                                disabled={updating}
                            >
                                <Ionicons name="close-circle-outline" size={16} color="#475569" />
                                <Text className="text-xs font-bold text-slate-600">Tutup</Text>
                            </TouchableOpacity>
                        </View>

                        {updating ? (
                            <ActivityIndicator size="small" color={uiColors.primary} style={{ marginTop: 12 }} />
                        ) : null}
                    </CardContent>
                </Card>
            </ScrollView>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onClose={alertConfig.onClose || (() => setAlertConfig((prev) => ({ ...prev, visible: false })))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}

const ComplaintThumb = ({ img, onZoom }) => {
    const rawPath = typeof img === 'string' ? img : (img?.image_path || img?.path || img?.url || img?.uri);
    const primary = getStorageUrl(rawPath);
    const fallback = getFallbackStorageUrl(rawPath);
    const [uri, setUri] = useState(primary);

    if (!uri) return null;

    return (
        <TouchableOpacity
            className="relative h-24 w-24 overflow-hidden rounded-xl border border-border bg-secondary"
            onPress={() => onZoom(uri)}
            activeOpacity={0.8}
        >
            <Image
                source={{ uri }}
                className="h-full w-full"
                resizeMode="cover"
                onError={() => {
                    if (fallback && uri !== fallback) {
                        setUri(fallback);
                    }
                }}
            />
            <View className="absolute bottom-1.5 right-1.5 rounded-md bg-slate-900/60 p-1">
                <Ionicons name="expand" size={14} color="#ffffff" />
            </View>
        </TouchableOpacity>
    );
};
