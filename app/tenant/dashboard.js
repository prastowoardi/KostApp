import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    BackHandler,
    Linking,
    Platform,
    RefreshControl,
    ScrollView,
    StatusBar,
    Text,
    ToastAndroid,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import LoadingScreen from '../../components/LoadingScreen';
import SmoothModal from '../../components/SmoothModal';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Separator } from '../../components/ui/separator';
import api, { clearAuthSession, getCleanToken } from '../../helpers/api';
import { formatRupiah } from '../../helpers/formatters';
import { syncPushTokenWithBackend } from '../../helpers/notificationHelper';
import { useAppStateResume } from '../../helpers/useAppStateResume';
import { uiColors } from '../../lib/theme';

const OWNER_WHATSAPP = 'https://wa.me/6285111203521';

export default function TenantDashboard() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [data, setData] = useState(null);
  const [tenantName, setTenantName] = useState('Penghuni');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rulesModalVisible, setRulesModalVisible] = useState(false);
  const dataRef = useRef(null);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    onConfirm: () => {},
  });

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent && !dataRef.current) {
        setLoading(true);
      }

      const cleanToken = await getCleanToken();
      if (!cleanToken) {
        await clearAuthSession();
        router.replace('/');
        return;
      }

      const response = await api.get('/me');
      if (response.data) {
        setData(response.data);
        dataRef.current = response.data;
        AsyncStorage.setItem('cached_tenant_data', JSON.stringify(response.data)).catch(() => {});
      }
    } catch (error) {
      console.log('Error Fetch Tenant Dashboard:', error?.response?.status, error?.message);
      if (error?.response?.status === 401) {
        await clearAuthSession();
        router.replace('/');
        return;
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    let isMounted = true;

    AsyncStorage.getItem('userData').then((userStr) => {
      if (userStr && isMounted) {
        try {
          const u = JSON.parse(userStr);
          if (u?.name) setTenantName(u.name);
        } catch {}
      }
    });

    AsyncStorage.getItem('cached_tenant_data').then((cachedStr) => {
      if (cachedStr && isMounted) {
        try {
          const parsed = JSON.parse(cachedStr);
          if (parsed && typeof parsed === 'object') {
            setData(parsed);
            dataRef.current = parsed;
            setLoading(false);
          }
        } catch {}
      }
      fetchData({ silent: Boolean(cachedStr) });
    }).catch(() => {
      fetchData({ silent: false });
    });

    syncPushTokenWithBackend().catch(() => {});

    return () => {
      isMounted = false;
    };
  }, [fetchData]);

  useAppStateResume(() => {
    fetchData({ silent: true });
  });

  useFocusEffect(
    useCallback(() => {
      fetchData({ silent: true });
    }, [fetchData])
  );

  useFocusEffect(
    useCallback(() => {
      let backPressCount = 0;
      let backTimer = null;

      const onBackPress = () => {
        if (Platform.OS !== 'android') return false;

        if (rulesModalVisible) {
          setRulesModalVisible(false);
          return true;
        }

        if (alertConfig.visible) {
          setAlertConfig((prev) => ({ ...prev, visible: false }));
          return true;
        }

        if (backPressCount === 0) {
          backPressCount += 1;
          ToastAndroid.show('Tekan sekali lagi untuk keluar', ToastAndroid.SHORT);
          backTimer = setTimeout(() => {
            backPressCount = 0;
          }, 2000);
          return true;
        } else {
          if (backTimer) clearTimeout(backTimer);
          BackHandler.exitApp();
          return true;
        }
      };

      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);

      return () => {
        if (backTimer) clearTimeout(backTimer);
        subscription.remove();
      };
    }, [rulesModalVisible, alertConfig.visible])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchData({ silent: false });
  };

  const handleLogout = () => {
    setAlertConfig({
      visible: true,
      title: 'Konfirmasi Keluar',
      message: 'Apakah Anda yakin ingin keluar dari akun penghuni?',
      type: 'confirmation',
      onConfirm: async () => {
        await clearAuthSession();
        setAlertConfig((prev) => ({ ...prev, visible: false }));
        router.replace('/');
      },
    });
  };

  const handleContactOwner = () => {
    const defaultMsg = `Halo Pengelola Serrata Kost, saya ${data?.name || 'penghuni'} (Kamar ${data?.room_number || '-'}), ingin menanyakan terkait kos.`;
    const url = `${OWNER_WHATSAPP}?text=${encodeURIComponent(defaultMsg)}`;
    Linking.openURL(url).catch(() => {
      setAlertConfig({
        visible: true,
        title: 'Error',
        message: 'Gagal membuka aplikasi WhatsApp.',
        type: 'error',
        onConfirm: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
      });
    });
  };

  if (loading) {
    return (
      <LoadingScreen
        title="Dashboard Penghuni"
        message="Memuat informasi sewa & kamar..."
        icon="home-outline"
      />
    );
  }

  const paymentStatus = (data?.payment_status || 'Belum Bayar').toLowerCase();
  const isLunas = paymentStatus === 'lunas' || paymentStatus === 'paid';
  const isPending = paymentStatus === 'pending' || paymentStatus === 'waiting';

  return (
    <View className="flex-1 bg-background">
      <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[uiColors.primary]}
            tintColor="#ffffff"
          />
        }
      >
        <LinearGradient
          colors={['#0f172a', '#1e293b', '#1e3a8a']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ paddingTop: insets.top + 16 }}
          className="rounded-b-[32px] px-5 pb-7"
        >
          <View className="mb-5 flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <View className="mb-1.5 flex-row items-center gap-1.5 self-start rounded-full border border-white/15 bg-white/10 px-2.5 py-1">
                <View className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                <Text className="text-[11px] font-semibold text-blue-100">Serrata Kost • Penghuni</Text>
              </View>
              <Text className="text-xs text-slate-300">Selamat Datang,</Text>
              <Text className="text-2xl font-bold text-white" numberOfLines={1}>
                {data?.name || tenantName || 'Penghuni'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleLogout}
              activeOpacity={0.75}
              className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
            >
              <Ionicons name="log-out-outline" size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <Card className="rounded-2xl border-white/15 bg-white shadow-lg">
            <CardContent className="flex-row items-center p-4 pt-4">
              <View className="flex-1 flex-row items-center">
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
                  <Ionicons name="bed" size={20} color={uiColors.primary} />
                </View>
                <View className="ml-2.5 flex-1">
                  <Text className="text-[11px] font-medium text-muted-foreground">Nomor Kamar</Text>
                  <Text className="text-sm font-bold text-foreground">Kamar {data?.room_number || '-'}</Text>
                </View>
              </View>

              <View className="mx-3 h-9 w-px bg-border" />

              <View className="flex-1 flex-row items-center">
                <View
                  className={`h-10 w-10 items-center justify-center rounded-xl ${
                    isLunas ? 'bg-emerald-50' : isPending ? 'bg-amber-50' : 'bg-red-50'
                  }`}
                >
                  <Ionicons
                    name="calendar"
                    size={20}
                    color={isLunas ? uiColors.success : isPending ? uiColors.warning : uiColors.destructive}
                  />
                </View>
                <View className="ml-2.5 flex-1">
                  <Text className="text-[11px] font-medium text-muted-foreground">Jatuh Tempo</Text>
                  <Text className="text-sm font-bold text-foreground">{data?.due_date || '-'}</Text>
                </View>
              </View>
            </CardContent>
          </Card>
        </LinearGradient>

        <View className="mx-auto w-full max-w-[760px] px-5 pt-5">
          <View className="mb-3 flex-row items-center justify-between">
            <Text className="text-base font-bold text-foreground">Status Tagihan Kamar</Text>
            {isLunas ? (
              <Badge variant="softSuccess" className="gap-1">
                <Ionicons name="shield-checkmark" size={13} color={uiColors.success} />
                <Text>Aman</Text>
              </Badge>
            ) : null}
          </View>

          {isLunas ? (
            <Card className="border-emerald-200">
              <CardContent className="p-4 pt-4">
                <View className="flex-row items-center">
                  <View className="h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50">
                    <Ionicons name="checkmark-done" size={26} color={uiColors.success} />
                  </View>
                  <View className="ml-3.5 flex-1">
                    <View className="mb-1 flex-row items-center gap-2">
                      <Badge variant="softSuccess" className="px-2.5 py-0.5">
                        <Text className="text-[10px]">LUNAS</Text>
                      </Badge>
                      <Text className="text-xs font-medium text-muted-foreground">Periode Aktif</Text>
                    </View>
                    <Text className="text-base font-bold text-foreground">Tagihan Periode Ini Beres! 🎉</Text>
                    <Text className="mt-0.5 text-xs text-muted-foreground">
                      Jatuh tempo berikutnya pada{' '}
                      <Text className="font-bold text-foreground">{data?.due_date || '-'}</Text>
                    </Text>
                  </View>
                </View>

                <Separator className="my-3.5" />

                <TouchableOpacity
                  className="flex-row items-center"
                  onPress={() => {
                    if (data?.latest_payment_id) {
                      router.push({
                        pathname: '/tenant/payment/detail',
                        params: { id: data.latest_payment_id },
                      });
                    } else {
                      router.push('/tenant/payment/history');
                    }
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="receipt-outline" size={16} color={uiColors.primary} />
                  <Text className="ml-2 flex-1 text-xs font-bold text-primary">
                    Lihat Detail & Bukti Pembayaran
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={uiColors.primary} />
                </TouchableOpacity>
              </CardContent>
            </Card>
          ) : isPending ? (
            <Card className="border-amber-200">
              <CardContent className="p-4 pt-4">
                <View className="flex-row items-center">
                  <View className="h-12 w-12 items-center justify-center rounded-2xl bg-amber-50">
                    <Ionicons name="time" size={26} color={uiColors.warning} />
                  </View>
                  <View className="ml-3.5 flex-1">
                    <Badge variant="softWarning" className="mb-1 self-start px-2.5 py-0.5">
                      <Text className="text-[10px]">MENUNGGU VERIFIKASI</Text>
                    </Badge>
                    <Text className="text-xl font-extrabold text-foreground">
                      {formatRupiah(data?.bill_amount || 0)}
                    </Text>
                    <Text className="mt-0.5 text-xs leading-4 text-muted-foreground">
                      Bukti transfer Anda sudah terkirim dan sedang dicek oleh pengelola.
                    </Text>
                  </View>
                </View>

                <Separator className="my-3.5" />

                <TouchableOpacity
                  className="flex-row items-center"
                  onPress={() => {
                    if (data?.latest_payment_id) {
                      router.push({
                        pathname: '/tenant/payment/detail',
                        params: { id: data.latest_payment_id },
                      });
                    } else {
                      router.push('/tenant/payment/history');
                    }
                  }}
                  activeOpacity={0.7}
                >
                  <Ionicons name="eye-outline" size={16} color={uiColors.warningDark} />
                  <Text className="ml-2 flex-1 text-xs font-bold text-amber-700">
                    Cek Status Bukti Transfer
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={uiColors.warningDark} />
                </TouchableOpacity>
              </CardContent>
            </Card>
          ) : (
            <Card className="border-red-200">
              <CardContent className="p-4 pt-4">
                <View className="mb-4 flex-row items-center">
                  <View className="flex-1">
                    <View className="mb-1.5 flex-row items-center gap-2">
                      <Badge variant="softDestructive" className="px-2.5 py-0.5">
                        <Text className="text-[10px]">BELUM BAYAR</Text>
                      </Badge>
                      {data?.days_left_msg ? (
                        <Text className="flex-1 text-xs font-semibold text-destructive" numberOfLines={1}>
                          {data.days_left_msg}
                        </Text>
                      ) : null}
                    </View>
                    <Text className="text-xs font-medium text-muted-foreground">Total Tagihan Sewa Kamar</Text>
                    <Text className="mt-0.5 text-2xl font-extrabold text-foreground">
                      {formatRupiah(data?.bill_amount || 0)}
                    </Text>
                  </View>
                  <View className="h-12 w-12 items-center justify-center rounded-2xl bg-red-50">
                    <Ionicons name="alert-circle" size={30} color={uiColors.destructive} />
                  </View>
                </View>

                <Button
                  className="h-12 overflow-hidden rounded-xl p-0"
                  onPress={() => router.push('/tenant/payment')}
                >
                  <LinearGradient
                    colors={['#0f172a', '#1e3a8a']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    className="h-full w-full flex-row items-center justify-center gap-2"
                  >
                    <Ionicons name="card-outline" size={18} color="#ffffff" />
                    <Text className="text-sm font-bold text-white">BAYAR SEKARANG</Text>
                    <Ionicons name="arrow-forward" size={16} color="#ffffff" />
                  </LinearGradient>
                </Button>
              </CardContent>
            </Card>
          )}

          <Text className="mb-3 mt-6 text-base font-bold text-foreground">Layanan Penghuni</Text>
          <View className="flex-row flex-wrap justify-between gap-y-3">
            <ActionMenu
              icon="card-outline"
              title="Bayar Tagihan"
              subtitle="Upload transfer"
              color={uiColors.success}
              bgClass="bg-emerald-50"
              onPress={() => router.push('/tenant/payment')}
            />
            <ActionMenu
              icon="wallet-outline"
              title="Riwayat Bayar"
              subtitle="Kwitansi sewa"
              color={uiColors.primary}
              bgClass="bg-accent"
              onPress={() => router.push('/tenant/payment/history')}
            />
            <ActionMenu
              icon="megaphone-outline"
              title="Lapor Keluhan"
              subtitle="Fasilitas rusak"
              color={uiColors.warning}
              bgClass="bg-amber-50"
              onPress={() => router.push('/tenant/report')}
            />
            <ActionMenu
              icon="receipt-outline"
              title="Riwayat Laporan"
              subtitle="Status proses"
              color="#8b5cf6"
              bgClass="bg-violet-50"
              onPress={() => router.push('/tenant/complaint-history')}
            />
            <ActionMenu
              icon="shield-checkmark-outline"
              title="Tata Tertib"
              subtitle="Aturan kost"
              color="#0284c7"
              bgClass="bg-sky-50"
              onPress={() => setRulesModalVisible(true)}
            />
            <ActionMenu
              icon="person-circle-outline"
              title="Profil Saya"
              subtitle="Info akun"
              color="#475569"
              bgClass="bg-secondary"
              onPress={() => router.push('/tenant/profile')}
            />
          </View>

          <Card className="mt-5 border-emerald-200 bg-emerald-50/50">
            <CardContent className="p-4 pt-4">
              <View className="mb-3.5 flex-row items-center">
                <View className="h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100">
                  <Ionicons name="logo-whatsapp" size={22} color={uiColors.whatsapp} />
                </View>
                <View className="ml-3 flex-1">
                  <Text className="text-sm font-bold text-foreground">Butuh Bantuan Langsung?</Text>
                  <Text className="mt-0.5 text-xs leading-4 text-muted-foreground">
                    Ada kendala darurat kamar atau pertanyaan seputar kos? Hubungi pengelola langsung via WhatsApp.
                  </Text>
                </View>
              </View>

              <Button
                className="h-11 gap-2 rounded-xl bg-[#16a34a]"
                onPress={handleContactOwner}
              >
                <Ionicons name="chatbubbles" size={16} color="#ffffff" />
                <Text className="text-xs font-bold text-white">Chat Pengelola Kost</Text>
              </Button>
            </CardContent>
          </Card>
        </View>
      </ScrollView>

      <SmoothModal
        visible={rulesModalVisible}
        onClose={() => setRulesModalVisible(false)}
        type="bottom"
        contentStyle={{ paddingHorizontal: 22, paddingTop: 6, paddingBottom: insets.bottom + 20 }}
      >
        <View className="mb-3 flex-row items-center justify-between pt-2">
          <View className="flex-row items-center gap-2">
            <Ionicons name="shield-checkmark" size={22} color={uiColors.navyRoyal} />
            <Text className="text-lg font-bold text-foreground">Tata Tertib Serrata Kost</Text>
          </View>
          <TouchableOpacity onPress={() => setRulesModalVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close" size={24} color={uiColors.mutedForeground} />
          </TouchableOpacity>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 460 }}>
          <RuleCategory icon="location" title="KETENTUAN UMUM" />
          <RuleItem num="1" title="Ketenangan & Keamanan" desc="Saling menjaga ketenangan dan keamanan ya, biar waktu istirahat makin pol dan nyaman." />
          <RuleItem num="2" title="Bebas Miras & Narkoba" desc="Lingkungan Serrata Kost wajib bersih dari Miras, Narkoba, atau barang terlarang lainnya." />
          <RuleItem num="3" title="No Smoking Inside" desc="Dilarang merokok di dalam kamar. Kamar harus tetap bersih dan wangi tanpa asap rokok." />
          <RuleItem num="4" title="Hewan Peliharaan" desc="Mohon maaf, Serrata Kost belum bisa menerima anabul atau hewan peliharaan apa pun." />
          <RuleItem num="5" title="Etika & Norma" desc="Saling menjaga etika bersosialisasi dan menghindari tindakan asusila demi kenyamanan bersama." />
          <RuleItem num="6" title="Jaga Nama Baik" desc="Mari kita jaga nama baik Serrata Kost bersama-sama di mana pun berada." />
          <RuleItem num="7" title="Pembayaran Tepat Waktu" desc="Pembayaran sewa kost wajib tepat waktu sesuai tanggal jatuh tempo yang telah disepakati." />

          <RuleCategory icon="time" title="JAM KEGIATAN & TAMU" />
          <RuleItem num="8" title="Jam Malam (Pukul 22.00 WIB)" desc="Batas jam malam maksimal pukul 22.00 WIB. Jika terpaksa pulang larut, wajib mengabari Ibu Kost terlebih dahulu." />
          <RuleItem num="9" title="Tamu Lawan Jenis" desc="Khusus tamu laki-laki dilarang masuk ke dalam kamar (bertemu di area teras/tamu saja)." />
          <RuleItem num="10" title="Keluarga Menginap" desc="Jika ada keluarga yang ingin menginap, wajib konfirmasi dan izin ke Ibu Kost terlebih dahulu (maksimal 2 orang)." />

          <RuleCategory icon="sparkles" title="KEBERSIHAN & KERAPIHAN" />
          <RuleItem num="11" title="Kamar & Kamar Mandi" desc="Kamar dan kamar mandi pribadi wajib dijaga tetap bersih dan rapi agar semakin betah." />
          <RuleItem num="12" title="Pembuangan Sampah" desc="Buang sampah pada tempatnya. Dilarang keras membuang sampah, tisu, atau pembalut ke dalam kloset agar tidak mampet." />
          <RuleItem num="13" title="Tempat Jemuran" desc="Jemur pakaian di area jemuran yang sudah disediakan, jangan menjemur di depan kamar agar lingkungan tetap rapi." />

          <RuleCategory icon="water" title="FASILITAS KOST" />
          <RuleItem num="14" title="Penggunaan Bijak" desc="Gunakan seluruh fasilitas kost dengan bijak, tertib, dan penuh rasa tanggung jawab." />
          <RuleItem num="15" title="Tanggung Jawab Kerusakan" desc="Jika terjadi kerusakan fasilitas akibat kelalaian pribadi, biaya perbaikannya ditanggung oleh penghuni." />
          <RuleItem num="16" title="Hemat Air & Energi" desc="Hemat penggunaan air dan listrik ya Kak, gunakan secukupnya saja sesuai kebutuhan." />
        </ScrollView>

        <Button
          variant="navy"
          className="mt-4"
          onPress={() => setRulesModalVisible(false)}
        >
          <Text className="font-bold text-white">Saya Mengerti & Patuh</Text>
        </Button>
      </SmoothModal>

      <GlobalAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        onConfirm={alertConfig.onConfirm}
        confirmText={alertConfig.type === 'confirmation' ? 'Keluar' : 'OK'}
        cancelText="Batal"
      />
    </View>
  );
}

const ActionMenu = ({ icon, title, subtitle, color, bgClass, onPress }) => (
  <Card className="w-[31.5%]" asChild>
    <TouchableOpacity onPress={onPress} activeOpacity={0.75}>
      <CardContent className="items-center px-2 py-4 pt-4">
        <View className={`mb-2 h-11 w-11 items-center justify-center rounded-2xl ${bgClass}`}>
          <Ionicons name={icon} size={22} color={color} />
        </View>
        <Text className="text-center text-xs font-bold text-foreground" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text className="mt-0.5 text-center text-[10px] text-muted-foreground" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </CardContent>
    </TouchableOpacity>
  </Card>
);

const RuleCategory = ({ icon, title }) => (
  <View className="mb-2.5 mt-3 flex-row items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5">
    <Ionicons name={icon} size={15} color={uiColors.navyRoyal} />
    <Text className="text-xs font-bold text-navy-royal">{title}</Text>
  </View>
);

const RuleItem = ({ num, title, desc }) => (
  <View className="mb-3 flex-row items-start">
    <View className="mt-0.5 h-6 w-6 items-center justify-center rounded-full bg-secondary">
      <Text className="text-[11px] font-bold text-navy-royal">{num}</Text>
    </View>
    <View className="ml-3 flex-1">
      <Text className="text-xs font-bold text-foreground">{title}</Text>
      <Text className="mt-0.5 text-xs leading-4 text-muted-foreground">{desc}</Text>
    </View>
  </View>
);
