import '@/lib/nativewindInterop';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { cn } from '@/lib/utils';

export default function ScreenHeader({
  title,
  subtitle,
  right,
  onBack,
  children,
  colors = ['#0f172a', '#1e293b', '#1e3a8a'],
  className,
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (router.canGoBack()) {
      router.back();
    }
  };

  return (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ paddingTop: insets.top + 14 }}
      className={cn('rounded-b-[28px] px-5 pb-6 shadow-md shadow-slate-900/15', className)}
    >
      <View className="flex-row items-center justify-between">
        <TouchableOpacity
          onPress={handleBack}
          activeOpacity={0.75}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
        >
          <Ionicons name="chevron-back" size={22} color="#ffffff" />
        </TouchableOpacity>
        <View className="mx-3 flex-1 items-center">
          <Text className="text-center text-lg font-bold text-white" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text className="mt-0.5 text-center text-xs text-slate-300" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? right : <View className="w-10" />}
      </View>
      {children}
    </LinearGradient>
  );
}
