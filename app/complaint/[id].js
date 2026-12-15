import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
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
import LoadingScreen from '../../components/LoadingScreen';
import ScreenHeader from '../../components/ScreenHeader';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Separator } from '../../components/ui/separator';
import api, { clearAuthSession } from '../../helpers/api';
import { formatDate, getFallbackStorageUrl, getStorageUrl } from '../../helpers/formatters';
import { uiColors } from '../../lib/theme';

export default function ComplaintDetailScreen() {
    const insets = useSafeAreaInsets();
    const { id } = useLocalSearchParams();
    const router = useRouter();

    const [complaint, setComplaint] = useState(null);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedImg, setSelectedImg] = useState(null);

    const fetchDetail = useCallback(async () => {
        try {
            const res = await api.get(`/complaints/${id}`);
            setComplaint(res.data?.data || res.data);
        } catch (e) {
            console.log('Error fetch tenant complaint detail:', e.response?.data || e.message);
            if (e.response?.status === 401) {
                await clearAuthSession();
                router.replace('/');
            }
        } finally {
            setLoading(false);
        }
    }, [id, router]);

    useEffect(() => {
        fetchDetail();
    }, [fetchDetail]);

    const getStatusConfig = (status) => {
        switch (status?.toLowerCase()) {
            case 'open':
                return { label: 'Terkirim (Menunggu)', variant: 'softPrimary' };
            case 'in_progress':
                return { label: 'Sedang Ditangani', variant: 'softWarning' };
            case 'resolved':
                return { label: 'Selesai', variant: 'softSuccess' };
            case 'closed':
                return { label: 'Ditutup', variant: 'muted' };
            default:
                return { label: status || 'Diproses', variant: 'softPrimary' };
        }
    };

    if (loading) {
        return <LoadingScreen title="Detail Keluhan" message="Memuat detail laporan..." icon="chatbubble-ellipses-outline" />;
    }

    if (!complaint) {
        return (
            <View className="flex-1 items-center justify-center bg-background p-6">
                <Ionicons name="alert-circle-outline" size={56} color={uiColors.input} />
                <Text className="mt-3 text-lg font-bold text-foreground">Laporan Tidak Ditemukan</Text>
                <Button className="mt-5 px-6" onPress={() => router.back()}>
                    <Text className="font-bold text-white">Kembali</Text>
                </Button>
            </View>
        );
    }

    const statusConfig = getStatusConfig(complaint.status);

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

            <ScreenHeader title="Detail Laporan Keluhan" />

            <ScrollView
                contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
                showsVerticalScrollIndicator={false}
            >
                <Card className="mx-auto w-full max-w-[680px]">
                    <CardContent className="p-5 pt-5">
                        <View className="mb-3 flex-row items-center justify-between gap-2">
                            <Badge variant="softPrimary">
                                <Text>{complaint.category ? complaint.category.toUpperCase() : 'UMUM'}</Text>
                            </Badge>
                            <Badge variant={statusConfig.variant}>
                                <Text>{statusConfig.label}</Text>
                            </Badge>
                        </View>

                        <Text className="text-xl font-bold text-foreground">{complaint.title}</Text>

                        <View className="mt-2 flex-row items-center gap-1.5">
                            <Ionicons name="time-outline" size={15} color={uiColors.subtleForeground} />
                            <Text className="text-xs text-muted-foreground">{formatDate(complaint.created_at, true)}</Text>
                        </View>

                        <Separator className="my-4" />

                        <Text className="mb-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Rincian Keluhan
                        </Text>
                        <Text className="text-[15px] leading-6 text-secondary-foreground">
                            {complaint.description}
                        </Text>

                        {complaint.response ? (
                            <View className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                                <View className="mb-1.5 flex-row items-center gap-2">
                                    <Ionicons name="chatbubble-ellipses" size={18} color={uiColors.success} />
                                    <Text className="text-sm font-bold text-emerald-800">
                                        Tanggapan Pengelola Kost:
                                    </Text>
                                </View>
                                <Text className="text-sm leading-5 text-emerald-900">{complaint.response}</Text>
                            </View>
                        ) : null}

                        <Separator className="my-4" />

                        <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Foto Bukti Lampiran
                        </Text>
                        <View className="flex-row flex-wrap gap-3">
                            {complaint.images && complaint.images.length > 0 ? (
                                complaint.images.map((img, index) => (
                                    <ComplaintTenantThumb
                                        key={index}
                                        img={img}
                                        onZoom={(uri) => {
                                            setSelectedImg(uri);
                                            setModalVisible(true);
                                        }}
                                    />
                                ))
                            ) : (
                                <View className="w-full items-center justify-center rounded-2xl border border-dashed border-border bg-secondary/50 py-8">
                                    <Ionicons name="image-outline" size={28} color={uiColors.input} />
                                    <Text className="mt-1.5 text-xs text-muted-foreground">Tidak ada foto lampiran</Text>
                                </View>
                            )}
                        </View>
                    </CardContent>
                </Card>
            </ScrollView>
        </View>
    );
}

const ComplaintTenantThumb = ({ img, onZoom }) => {
    const rawPath = typeof img === 'string' ? img : (img?.image_path || img?.path || img?.url || img?.uri);
    const primary = getStorageUrl(rawPath);
    const fallback = getFallbackStorageUrl(rawPath);
    const [uri, setUri] = useState(primary);

    if (!uri) return null;

    return (
        <TouchableOpacity
            className="relative h-28 w-28 overflow-hidden rounded-xl border border-border bg-secondary"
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
