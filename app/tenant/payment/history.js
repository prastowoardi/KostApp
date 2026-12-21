import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
    ActivityIndicator,
    FlatList,
    RefreshControl,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import api, { clearAuthSession } from "../../../helpers/api";
import { formatRupiah, formatDate, formatMonthYear } from "../../../helpers/formatters";
import styles from "../../../styles/tenantPaymentHistory.styles";

export default function PaymentHistory() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState(null);

  const fetchHistory = useCallback(async () => {
    try {
      setFetchError(null);
      const response = await api.get('/tenant/payments');
      const arrayData = response.data?.data || response.data || [];
      if (Array.isArray(arrayData)) {
        setPayments(arrayData);
      } else {
        setPayments([]);
      }
    } catch (error) {
      console.log("Error fetch payment history:", error.response?.data || error.message);
      if (error.response?.status === 401) {
        await clearAuthSession();
        router.replace("/");
        return;
      }
      setFetchError(error.response?.data?.message || "Gagal memuat riwayat pembayaran. Periksa koneksi Anda.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchHistory();
  };

  const renderItem = ({ item }) => {
    if (!item) return null;
    const statusLower = (item.status || "").toLowerCase();
    const isPaid = statusLower === "paid" || statusLower === "lunas" || statusLower === "verified";
    const isPending = statusLower === "pending";

    const statusBg = isPaid ? "#ecfdf5" : isPending ? "#fffbeb" : "#fef2f2";
    const statusColor = isPaid ? "#047857" : isPending ? "#b45309" : "#b91c1c";
    const statusLabel = isPaid ? "Lunas" : isPending ? "Menunggu" : "Ditolak";
    const targetId = item.uuid || item.id;

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() =>
          router.push({
            pathname: "/tenant/payment/detail",
            params: { id: targetId },
          })
        }
        activeOpacity={0.8}
      >
        <View style={styles.cardHeader}>
          <View style={styles.invoiceRow}>
            <Ionicons name="receipt-outline" size={16} color="#2563eb" />
            <Text style={styles.invoiceText} numberOfLines={1}>#{item.invoice_number || "INV-000"}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
            <Text style={[styles.statusBadgeText, { color: statusColor }]}>
              {statusLabel}
            </Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.cardBody}>
          <View style={{ flex: 1 }}>
            <Text style={styles.periodLabel}>Periode Sewa</Text>
            <Text style={styles.periodValue}>
              {item.period_month ? formatMonthYear(item.period_month) : "-"}
            </Text>
            <Text style={styles.paymentDate}>
              Dibayar: {formatDate(item.payment_date || item.created_at)}
            </Text>
          </View>

          <View style={{ alignItems: "flex-end" }}>
            <Text style={styles.amountLabel}>Total Tagihan</Text>
            <Text style={styles.amountValue}>
              {formatRupiah(item.total || item.amount || 0)}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

      {/* Header */}
      <LinearGradient
        colors={["#0f172a", "#1e293b", "#1e3a8a"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + 16 }]}
      >
        <View style={styles.headerTop}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" accessibilityLabel="Kembali">
            <Ionicons name="chevron-back" size={24} color="white" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Riwayat Pembayaran</Text>
          <View style={{ width: 40 }} />
        </View>
      </LinearGradient>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color="#1e3a8a" />
          <Text style={styles.loadingText}>Memuat riwayat transaksi...</Text>
        </View>
      ) : (
        <FlatList
          data={payments}
          keyExtractor={(item, idx) => String(item.uuid || item.id || idx)}
          renderItem={renderItem}
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={["#2563eb"]}
              tintColor="#2563eb"
            />
          }
          ListEmptyComponent={
            fetchError ? (
              <View style={styles.emptyContainer}>
                <Ionicons name="cloud-offline-outline" size={52} color="#b91c1c" />
                <Text style={styles.emptyTitle}>Gagal Memuat Riwayat</Text>
                <Text style={styles.emptySubtitle}>{fetchError}</Text>
                <TouchableOpacity
                  onPress={() => {
                    setLoading(true);
                    fetchHistory();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Coba muat ulang riwayat pembayaran"
                  style={{ marginTop: 14, minHeight: 44, paddingHorizontal: 20, backgroundColor: "#1e3a8a", borderRadius: 12, justifyContent: "center", alignItems: "center" }}
                >
                  <Text style={{ color: "#ffffff", fontWeight: "700", fontSize: 14 }}>Coba Lagi</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.emptyContainer}>
                <Ionicons name="receipt-outline" size={56} color="#94a3b8" />
                <Text style={styles.emptyTitle}>Belum Ada Pembayaran</Text>
                <Text style={styles.emptySubtitle}>
                  Riwayat pembayaran sewa kamar Anda akan muncul di sini.
                </Text>
              </View>
            )
          }
        />
      )}
    </View>
  );
}
