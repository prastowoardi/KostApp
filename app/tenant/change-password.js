import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../components/GlobalAlert';
import ScreenHeader from '../../components/ScreenHeader';
import { Button } from '../../components/ui/button';
import { Card, CardContent } from '../../components/ui/card';
import { Label } from '../../components/ui/label';
import api from '../../helpers/api';
import { uiColors } from '../../lib/theme';

export default function ChangePasswordScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const [form, setForm] = useState({
    current_password: '',
    new_password: '',
    new_password_confirmation: '',
  });

  const [showPass, setShowPass] = useState({
    old: false,
    new: false,
    confirm: false,
  });

  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    onConfirm: () => {},
  });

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

  const handleChangePassword = async () => {
    if (
      !form.current_password.trim() ||
      !form.new_password.trim() ||
      !form.new_password_confirmation.trim()
    ) {
      return showAlert('Peringatan', 'Semua kolom password wajib diisi.', 'warning');
    }

    if (form.new_password.length < 8) {
      return showAlert('Peringatan', 'Password baru minimal terdiri dari 8 karakter.', 'warning');
    }

    if (form.new_password !== form.new_password_confirmation) {
      return showAlert(
        'Peringatan',
        'Konfirmasi password baru tidak cocok. Periksa kembali input Anda.',
        'warning'
      );
    }

    setLoading(true);
    try {
      await api.post('/change-password', form);

      showAlert(
        'Berhasil',
        'Password Anda telah berhasil diperbarui. Silakan gunakan password baru pada sesi masuk berikutnya.',
        'success',
        () => router.back()
      );
    } catch (error) {
      console.log('Change Password Error:', error.response?.data || error.message);
      const errorMsg =
        error.response?.data?.message ||
        'Gagal mengubah password. Pastikan password lama Anda benar.';
      showAlert('Gagal', errorMsg, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-background"
    >
      <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

      <ScreenHeader title="Ubah Password" />

      <ScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Card className="mx-auto w-full max-w-[560px]">
          <CardContent className="p-5 pt-5">
            <View className="mb-5 flex-row items-center gap-3 rounded-2xl border border-blue-200 bg-accent p-3.5">
              <Ionicons name="shield-checkmark-outline" size={22} color={uiColors.primary} />
              <Text className="flex-1 text-xs leading-5 text-accent-foreground">
                Gunakan kombinasi minimal 8 karakter dengan angka dan huruf demi keamanan akun Anda.
              </Text>
            </View>

            <PasswordField
              label="Password Lama *"
              icon="lock-closed-outline"
              placeholder="Masukkan password saat ini"
              value={form.current_password}
              onChangeText={(text) => setForm({ ...form, current_password: text })}
              visible={showPass.old}
              onToggle={() => setShowPass({ ...showPass, old: !showPass.old })}
            />

            <PasswordField
              label="Password Baru (Min. 8 Karakter) *"
              icon="key-outline"
              placeholder="Masukkan password baru"
              value={form.new_password}
              onChangeText={(text) => setForm({ ...form, new_password: text })}
              visible={showPass.new}
              onToggle={() => setShowPass({ ...showPass, new: !showPass.new })}
            />

            <PasswordField
              label="Konfirmasi Password Baru *"
              icon="checkmark-done-outline"
              placeholder="Ketik ulang password baru"
              value={form.new_password_confirmation}
              onChangeText={(text) => setForm({ ...form, new_password_confirmation: text })}
              visible={showPass.confirm}
              onToggle={() => setShowPass({ ...showPass, confirm: !showPass.confirm })}
            />

            <Button
              className="mt-2 h-14 overflow-hidden rounded-2xl p-0"
              onPress={handleChangePassword}
              disabled={loading}
            >
              <LinearGradient
                colors={['#0f172a', '#1e3a8a']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                className="h-full w-full items-center justify-center"
              >
                {loading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text className="text-sm font-bold tracking-wider text-white">
                    SIMPAN PASSWORD BARU
                  </Text>
                )}
              </LinearGradient>
            </Button>
          </CardContent>
        </Card>
      </ScrollView>

      <GlobalAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        type={alertConfig.type}
        onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
        onConfirm={alertConfig.onConfirm}
      />
    </KeyboardAvoidingView>
  );
}

const PasswordField = ({ label, icon, placeholder, value, onChangeText, visible, onToggle }) => (
  <View className="mb-4">
    <Label className="mb-2 text-xs font-bold text-secondary-foreground">{label}</Label>
    <View className="flex-row items-center rounded-xl border border-input bg-background px-3.5">
      <Ionicons name={icon} size={18} color={uiColors.primary} />
      <TextInput
        className="ml-2.5 h-12 flex-1 text-base text-foreground"
        placeholder={placeholder}
        placeholderTextColor={uiColors.subtleForeground}
        secureTextEntry={!visible}
        value={value}
        onChangeText={onChangeText}
      />
      <TouchableOpacity onPress={onToggle} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Ionicons
          name={visible ? 'eye-off-outline' : 'eye-outline'}
          size={20}
          color={uiColors.subtleForeground}
        />
      </TouchableOpacity>
    </View>
  </View>
);
