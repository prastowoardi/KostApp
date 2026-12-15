import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    Linking,
    RefreshControl,
    ScrollView,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import LoadingScreen from '../../components/LoadingScreen';
import { Badge } from '../../components/ui/badge';
import { Card, CardContent } from '../../components/ui/card';
import { Separator } from '../../components/ui/separator';
import api, { clearAuthSession } from '../../helpers/api';
import { getAppVersionLabel, triggerOtaUpdateCheck } from '../../helpers/otaHelper';
import { uiColors } from '../../lib/theme';

const OWNER_WHATSAPP = 'https://wa.me/6285111203521';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    onConfirm: () => {},
  });

  const fetchProfile = useCallback(async () => {
    try {
      const response = await api.get('/me');
      const userData = response.data?.user || response.data;
      if (userData) {
        setUser(userData);
        await AsyncStorage.setItem('userData', JSON.stringify(userData));
      }
    } catch (error) {
      console.log('Fetch Profile Error:', error.response?.data || error.message);
      if (error.response?.status === 401) {
        await clearAuthSession();
        router.replace('/');
        return;
      }
      const localData = await AsyncStorage.getItem('userData');
      if (localData) setUser(JSON.parse(localData));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      fetchProfile();
    }, [fetchProfile])
  );

  const onRefresh = () => {
    setRefreshing(true);
    fetchProfile();
  };

  const showAlert = (title, message, type = 'info', onConfirm = null) => {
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

  const handleLogout = () => {
    showAlert(
      'Konfirmasi Keluar',
      'Apakah Anda yakin ingin keluar dari aplikasi?',
      'confirmation',
      async () => {
        await clearAuthSession();
        router.replace('/');
      }
    );
  };

  if (loading) {
    return <LoadingScreen title="Profil Saya" message="Memuat profil..." icon="person-outline" />;
  }

  const userName = user?.name || 'Penghuni';
  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <View className="flex-1 bg-background">
      <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

      <LinearGradient
        colors={['#0f172a', '#1e293b', '#1e3a8a']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ paddingTop: insets.top + 16 }}
        className="rounded-b-[32px] px-5 pb-8"
      >
        <View className="flex-row items-center justify-between">
          <TouchableOpacity
            onPress={() => router.back()}
            className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
          >
            <Ionicons name="chevron-back" size={22} color="#ffffff" />
          </TouchableOpacity>
          <Text className="text-lg font-bold text-white">Profil Saya</Text>
          <View className="w-10" />
        </View>

        <View className="mt-5 items-center">
          <View className="mb-3 h-20 w-20 items-center justify-center rounded-full border-2 border-white/30 bg-white/20">
            <Text className="text-3xl font-extrabold text-white">{userInitial}</Text>
          </View>
          <Text className="text-xl font-bold text-white">{userName}</Text>
          <Badge className="mt-2 gap-1.5 border border-white/20 bg-white/15 px-3.5 py-1.5">
            <Ionicons name="bed-outline" size={14} color="#ffffff" />
            <Text className="text-xs font-semibold text-white">
              Kamar {user?.room_number || '-'}
            </Text>
          </Badge>
        </View>
      </LinearGradient>

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[uiColors.primary]}
            tintColor={uiColors.primary}
          />
        }
      >
        <Card className="mx-auto mb-4 w-full max-w-[680px]">
          <CardContent className="p-5 pt-5">
            <Text className="mb-4 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Informasi Pribadi
            </Text>

            <InfoItem icon="mail-outline" label="Alamat Email" value={user?.email || '-'} />
            <InfoItem
              icon="call-outline"
              label="Nomor Handphone"
              value={user?.phone || '-'}
              onPress={() => {
                if (user?.phone) {
                  Linking.openURL(`tel:${user.phone}`).catch(() => {});
                }
              }}
            />
            <InfoItem icon="card-outline" label="Nomor KTP" value={user?.id_card || '-'} />
            <InfoItem icon="location-outline" label="Alamat Asal" value={user?.address || '-'} isLast />
          </CardContent>
        </Card>

        <Card className="mx-auto mb-5 w-full max-w-[680px]">
          <CardContent className="p-5 pt-5">
            <Text className="mb-3 text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Pengaturan Akun
            </Text>

            <MenuButton
              icon="lock-closed-outline"
              label="Ubah Password"
              onPress={() => router.push('/tenant/change-password')}
            />
            <MenuButton
              icon="cloud-download-outline"
              label="Cek Pembaruan Aplikasi"
              color={uiColors.primary}
              onPress={triggerOtaUpdateCheck}
            />
            <MenuButton
              icon="logo-whatsapp"
              label="Hubungi Pengelola Kost"
              color={uiColors.success}
              onPress={() => Linking.openURL(OWNER_WHATSAPP).catch(() => {})}
            />
            <MenuButton
              icon="log-out-outline"
              label="Keluar dari Aplikasi"
              color={uiColors.destructive}
              onPress={handleLogout}
              showDivider={false}
            />
          </CardContent>
        </Card>

        <Text className="text-center text-xs text-muted-foreground">
          Serrata Kost Management v{getAppVersionLabel()}
        </Text>
      </ScrollView>

      <GlobalAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        onConfirm={alertConfig.onConfirm}
        confirmText="Keluar"
        cancelText="Batal"
      />
    </View>
  );
}

const InfoItem = ({ icon, label, value, onPress, isLast = false }) => (
  <TouchableOpacity
    className={`flex-row items-center ${isLast ? '' : 'mb-3.5'}`}
    onPress={onPress}
    disabled={!onPress}
    activeOpacity={0.7}
  >
    <View className="h-10 w-10 items-center justify-center rounded-xl bg-accent">
      <Ionicons name={icon} size={18} color={uiColors.primary} />
    </View>
    <View className="ml-3 flex-1">
      <Text className="text-[11px] font-medium text-muted-foreground">{label}</Text>
      <Text className="mt-0.5 text-sm font-semibold text-foreground">{value}</Text>
    </View>
    {onPress ? <Ionicons name="chevron-forward" size={16} color={uiColors.input} /> : null}
  </TouchableOpacity>
);

const MenuButton = ({ icon, label, color = uiColors.foreground, onPress, showDivider = true }) => (
  <>
    <TouchableOpacity
      className="flex-row items-center py-3"
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Ionicons name={icon} size={20} color={color} style={{ marginRight: 12 }} />
      <Text style={{ color }} className="flex-1 text-sm font-semibold">
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={18} color={uiColors.input} />
    </TouchableOpacity>
    {showDivider ? <Separator /> : null}
  </>
);
