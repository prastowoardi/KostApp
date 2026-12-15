import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    FlatList,
    RefreshControl,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import LoadingScreen from '../../components/LoadingScreen';
import ScreenHeader from '../../components/ScreenHeader';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Separator } from '../../components/ui/separator';
import api, { clearAuthSession } from '../../helpers/api';
import { formatDate } from '../../helpers/formatters';
import { uiColors } from '../../lib/theme';

export default function ComplaintHistoryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/tenant/dashboard');
    }
  };

  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'error',
    onClose: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
  });

  const fetchComplaints = useCallback(async () => {
    try {
      const response = await api.get('/complaints');
      setComplaints(response.data?.data || response.data || []);
    } catch (e) {
      if (e.response?.status === 401) {
        await clearAuthSession();
        router.replace('/');
        return;
      }
      setAlertConfig({
        visible: true,
        title: 'Gagal Memuat',
        message:
          e.response?.data?.message ||
          'Tidak dapat mengambil riwayat komplain.',
        type: 'error',
        onClose: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      fetchComplaints();
    }, [fetchComplaints])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchComplaints();
  };

  const getStatusConfig = (status) => {
    switch (status?.toLowerCase()) {
      case 'open':
        return { label: 'Menunggu', variant: 'softPrimary' };
      case 'in_progress':
        return { label: 'Diproses', variant: 'softWarning' };
      case 'resolved':
        return { label: 'Selesai', variant: 'softSuccess' };
      case 'closed':
        return { label: 'Ditutup', variant: 'muted' };
      default:
        return { label: status || 'Baru', variant: 'softPrimary' };
    }
  };

  const renderItem = ({ item }) => {
    const statusConfig = getStatusConfig(item.status);
    const targetId = item.uuid || item.id;

    return (
      <Card className="mb-3.5" asChild>
        <TouchableOpacity
          onPress={() => router.push(`/complaint/${targetId}`)}
          activeOpacity={0.8}
        >
          <CardContent className="p-4 pt-4">
            <View className="mb-2.5 flex-row items-center justify-between gap-2">
              <Badge variant="softPrimary">
                <Text>{item.category ? item.category.toUpperCase() : 'UMUM'}</Text>
              </Badge>
              <Badge variant={statusConfig.variant}>
                <Text>{statusConfig.label}</Text>
              </Badge>
            </View>

            <Text className="text-base font-bold text-foreground" numberOfLines={2}>
              {item.title}
            </Text>
            <Text className="mt-1 text-sm leading-5 text-muted-foreground" numberOfLines={2}>
              {item.description}
            </Text>

            <Separator className="my-3" />

            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-1.5">
                <Ionicons name="time-outline" size={14} color={uiColors.subtleForeground} />
                <Text className="text-xs text-muted-foreground">{formatDate(item.created_at, true)}</Text>
              </View>
              <View className="flex-row items-center gap-0.5">
                <Text className="text-xs font-bold text-primary">Lihat Detail</Text>
                <Ionicons name="chevron-forward" size={14} color={uiColors.primary} />
              </View>
            </View>
          </CardContent>
        </TouchableOpacity>
      </Card>
    );
  };

  return (
    <View className="flex-1 bg-background">
      <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

      <ScreenHeader
        title="Riwayat Komplain"
        onBack={handleBack}
        right={
          <TouchableOpacity
            onPress={() => router.push('/tenant/report')}
            activeOpacity={0.75}
            className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
          >
            <Ionicons name="add" size={22} color="#ffffff" />
          </TouchableOpacity>
        }
      />

      {loading ? (
        <LoadingScreen title="Riwayat Komplain" message="Memuat riwayat keluhan..." icon="chatbubbles-outline" />
      ) : (
        <FlatList
          data={complaints}
          keyExtractor={(item) => (item.uuid || item.id || Math.random()).toString()}
          renderItem={renderItem}
          contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 24, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[uiColors.primary]}
              tintColor={uiColors.primary}
            />
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-16">
              <Ionicons name="chatbubbles-outline" size={56} color={uiColors.input} />
              <Text className="mt-3 text-lg font-bold text-foreground">Belum Ada Laporan</Text>
              <Text className="mt-1.5 max-w-[280px] text-center text-sm leading-5 text-muted-foreground">
                Semua keluhan fasilitas atau kamar yang Anda laporkan akan tersimpan di sini.
              </Text>
              <Button className="mt-5 gap-2 px-6" onPress={() => router.push('/tenant/report')}>
                <Ionicons name="add-circle-outline" size={18} color="#ffffff" />
                <Text className="font-bold text-white">Buat Laporan Baru</Text>
              </Button>
            </View>
          }
        />
      )}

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
