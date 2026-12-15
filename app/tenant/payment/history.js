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
import LoadingScreen from '../../../components/LoadingScreen';
import ScreenHeader from '../../../components/ScreenHeader';
import { Badge } from '../../../components/ui/badge';
import { Card, CardContent } from '../../../components/ui/card';
import { Separator } from '../../../components/ui/separator';
import api, { clearAuthSession } from '../../../helpers/api';
import { formatDate, formatMonthYear, formatRupiah } from '../../../helpers/formatters';
import { uiColors } from '../../../lib/theme';

export default function PaymentHistory() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchHistory = useCallback(async () => {
    try {
      const response = await api.get('/tenant/payments');
      const arrayData = response.data?.data || response.data || [];
      if (Array.isArray(arrayData)) {
        setPayments(arrayData);
      } else {
        setPayments([]);
      }
    } catch (error) {
      console.log('Error fetch payment history:', error.response?.data || error.message);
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
      fetchHistory();
    }, [fetchHistory])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchHistory();
  };

  const renderItem = ({ item }) => {
    if (!item) return null;
    const statusLower = (item.status || '').toLowerCase();
    const isPaid = statusLower === 'paid' || statusLower === 'lunas' || statusLower === 'verified';
    const isPending = statusLower === 'pending';

    const statusVariant = isPaid ? 'softSuccess' : isPending ? 'softWarning' : 'softDestructive';
    const statusLabel = isPaid ? 'Lunas' : isPending ? 'Menunggu' : 'Ditolak';
    const targetId = item.uuid || item.id;

    return (
      <Card className="mb-3.5" asChild>
        <TouchableOpacity
          onPress={() =>
            router.push({
              pathname: '/tenant/payment/detail',
              params: { id: targetId },
            })
          }
          activeOpacity={0.8}
        >
          <CardContent className="p-4 pt-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-2">
                <Ionicons name="receipt-outline" size={16} color={uiColors.primary} />
                <Text className="text-sm font-bold text-foreground">
                  #{item.invoice_number || 'INV-000'}
                </Text>
              </View>
              <Badge variant={statusVariant}>
                <Text>{statusLabel}</Text>
              </Badge>
            </View>

            <Separator className="my-3" />

            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Text className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Periode Sewa
                </Text>
                <Text className="mt-0.5 text-base font-bold text-foreground">
                  {item.period_month ? formatMonthYear(item.period_month) : '-'}
                </Text>
                <Text className="mt-1 text-xs text-muted-foreground">
                  Dibayar: {formatDate(item.payment_date || item.created_at)}
                </Text>
              </View>

              <View className="items-end">
                <Text className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                  Total Tagihan
                </Text>
                <Text className="mt-0.5 text-base font-bold text-primary">
                  {formatRupiah(item.total || item.amount || 0)}
                </Text>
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

      <ScreenHeader title="Riwayat Pembayaran" />

      {loading ? (
        <LoadingScreen title="Riwayat Pembayaran" message="Memuat riwayat transaksi..." icon="receipt-outline" />
      ) : (
        <FlatList
          data={payments}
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
              <Ionicons name="receipt-outline" size={56} color={uiColors.input} />
              <Text className="mt-3 text-lg font-bold text-foreground">Belum Ada Pembayaran</Text>
              <Text className="mt-1.5 max-w-[280px] text-center text-sm leading-5 text-muted-foreground">
                Riwayat pembayaran sewa kamar Anda akan muncul di sini.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}
