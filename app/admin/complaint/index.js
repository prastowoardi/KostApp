import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../components/GlobalAlert';
import LoadingScreen from '../../../components/LoadingScreen';
import ScreenHeader from '../../../components/ScreenHeader';
import SmoothModal from '../../../components/SmoothModal';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { Separator } from '../../../components/ui/separator';
import api, { clearAuthSession } from '../../../helpers/api';
import { formatDate } from '../../../helpers/formatters';
import { uiColors } from '../../../lib/theme';

export default function AdminComplaints() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'success',
  });

  const showAlert = (title, message, type = 'success') => {
    setAlertConfig({ visible: true, title, message, type });
  };

  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [filterStatus, setFilterStatus] = useState('all');
  const [reply, setReply] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchComplaints = useCallback(async () => {
    try {
      const response = await api.get('/admin/complaints');
      if (response.data && response.data.data) {
        setComplaints(response.data.data);
      }
    } catch (error) {
      if (error.response?.status === 401) {
        await clearAuthSession();
        router.replace('/');
      }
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

  const handleUpdateStatus = async (status) => {
    if (!reply && status === 'resolved') {
      showAlert(
        'Oops',
        'Berikan pesan solusi sebelum menyelesaikan laporan.',
        'warning'
      );
      return;
    }

    const dbStatus = status === 'process' ? 'in_progress' : status;
    const targetId = selectedItem?.uuid || selectedItem?.id;

    setSubmitting(true);
    try {
      await api.post(`/admin/complaints/${targetId}/respond`, {
        status: dbStatus,
        response: reply,
      });

      showAlert('Berhasil', 'Laporan berhasil diperbarui.', 'success');
      setModalVisible(false);
      setReply('');
      fetchComplaints();
    } catch (e) {
      showAlert(
        'Gagal',
        e.response?.data?.message || 'Terjadi kesalahan sistem.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const filteredComplaints = complaints.filter((item) => {
    if (filterStatus === 'all') return true;
    if (filterStatus === 'open') return item.status === 'open';
    if (filterStatus === 'in_progress') return item.status === 'in_progress';
    if (filterStatus === 'resolved') return item.status === 'resolved' || item.status === 'closed';
    return true;
  });

  const getStatusBadge = (status) => {
    switch (status) {
      case 'open':
        return { label: 'Baru', variant: 'softPrimary' };
      case 'in_progress':
        return { label: 'Diproses', variant: 'softWarning' };
      case 'resolved':
        return { label: 'Selesai', variant: 'softSuccess' };
      case 'closed':
        return { label: 'Ditutup', variant: 'muted' };
      default:
        return { label: status, variant: 'muted' };
    }
  };

  const renderItem = ({ item }) => {
    const statusBadge = getStatusBadge(item.status);
    const targetId = item.uuid || item.id;

    return (
      <Card className="mb-3.5" asChild>
        <TouchableOpacity
          onPress={() => router.push(`/admin/complaint/${targetId}`)}
          activeOpacity={0.8}
        >
          <CardContent className="p-4 pt-4">
            <View className="mb-2.5 flex-row items-center justify-between gap-2">
              <Badge variant="softPrimary">
                <Text>{item.category ? item.category.toUpperCase() : 'UMUM'}</Text>
              </Badge>
              <Badge variant={statusBadge.variant}>
                <Text>{statusBadge.label}</Text>
              </Badge>
            </View>

            <Text className="text-base font-bold text-foreground" numberOfLines={2}>
              {item.title}
            </Text>
            <Text className="mt-1 text-sm leading-5 text-muted-foreground" numberOfLines={2}>
              {item.description}
            </Text>

            <Separator className="my-3" />

            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1">
                <Text className="text-xs font-bold text-foreground" numberOfLines={1}>
                  {item.tenant?.user?.name || item.tenant?.name || 'Penghuni'}
                </Text>
                <Text className="mt-0.5 text-[11px] text-muted-foreground">
                  Kamar {item.room?.room_number || '-'} • {formatDate(item.created_at)}
                </Text>
              </View>

              <TouchableOpacity
                className="flex-row items-center gap-1.5 rounded-xl border border-blue-200 bg-accent px-3 py-2"
                onPress={(e) => {
                  e.stopPropagation();
                  setSelectedItem(item);
                  setReply(item.response || '');
                  setModalVisible(true);
                }}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={15} color={uiColors.primary} />
                <Text className="text-xs font-bold text-primary">Respon</Text>
              </TouchableOpacity>
            </View>
          </CardContent>
        </TouchableOpacity>
      </Card>
    );
  };

  return (
    <View className="flex-1 bg-background">
      <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

      <ScreenHeader title="Komplain Penghuni">
        <View className="mt-4 flex-row gap-2">
          {[
            { key: 'all', label: 'Semua' },
            { key: 'open', label: 'Baru' },
            { key: 'in_progress', label: 'Diproses' },
            { key: 'resolved', label: 'Selesai' },
          ].map((tab) => {
            const active = filterStatus === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                className={`flex-1 items-center rounded-xl py-2 ${
                  active ? 'bg-white' : 'bg-white/15'
                }`}
                onPress={() => setFilterStatus(tab.key)}
              >
                <Text
                  className={`text-xs font-bold ${
                    active ? 'text-navy' : 'text-white'
                  }`}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScreenHeader>

      {loading ? (
        <LoadingScreen
          title="Komplain Penghuni"
          message="Memuat daftar laporan & komplain..."
          icon="chatbox-ellipses-outline"
          fullscreen={false}
        />
      ) : (
        <FlatList
          data={filteredComplaints}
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
              <Text className="mt-3 text-lg font-bold text-foreground">Tidak Ada Komplain</Text>
              <Text className="mt-1.5 text-center text-sm text-muted-foreground">
                Tidak ada laporan keluhan dengan status ini.
              </Text>
            </View>
          }
        />
      )}

      <SmoothModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        type="bottom"
        contentStyle={{ paddingHorizontal: 22, paddingTop: 6, paddingBottom: insets.bottom + 20 }}
      >
        <View className="mb-1 flex-row items-center justify-between pt-2">
          <Text className="text-lg font-bold text-foreground">Tanggapi Komplain</Text>
          <TouchableOpacity onPress={() => setModalVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close" size={24} color={uiColors.mutedForeground} />
          </TouchableOpacity>
        </View>

        <Text className="mb-3 text-xs font-medium text-muted-foreground">
          {selectedItem?.title} • {selectedItem?.tenant?.name}
        </Text>

        <Input
          className="mb-4 min-h-[100px] bg-background py-3"
          placeholder="Tulis pesan/respon untuk penghuni..."
          multiline
          numberOfLines={4}
          value={reply}
          onChangeText={setReply}
          textAlignVertical="top"
        />

        <View className="flex-row gap-3">
          <Button
            variant="outline"
            className="flex-1 gap-1.5 border-blue-200 bg-accent"
            onPress={() => handleUpdateStatus('process')}
            disabled={submitting}
          >
            <Ionicons name="time" size={16} color={uiColors.primary} />
            <Text className="text-xs font-bold text-primary">Proses</Text>
          </Button>

          <Button
            variant="success"
            className="flex-1 gap-1.5"
            onPress={() => handleUpdateStatus('resolved')}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#ffffff" />
            ) : (
              <>
                <Ionicons name="checkmark-circle" size={16} color="#ffffff" />
                <Text className="text-xs font-bold text-white">Selesaikan</Text>
              </>
            )}
          </Button>
        </View>
      </SmoothModal>

      <GlobalAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
      />
    </View>
  );
}
