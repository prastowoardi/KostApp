import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    Linking,
    RefreshControl,
    ScrollView,
    StatusBar,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import GlobalAlert from '../../../components/GlobalAlert';
import LoadingScreen from '../../../components/LoadingScreen';
import SmoothModal from '../../../components/SmoothModal';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card, CardContent } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import api, { API_URL, clearAuthSession } from '../../../helpers/api';
import { deleteFinanceTransaction } from '../../../helpers/financeApi';
import {
    formatDate,
    formatRupiah,
    getFallbackStorageUrl,
    getStorageUrl,
} from '../../../helpers/formatters';
import { uiColors } from '../../../lib/theme';

export default function FinanceIndex() {
    const insets = useSafeAreaInsets();
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [filterType, setFilterType] = useState('all');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [datePreset, setDatePreset] = useState('all');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [searchQuery, setSearchQuery] = useState('');

    const [filterModalVisible, setFilterModalVisible] = useState(false);
    const [draftType, setDraftType] = useState('all');
    const [draftCategory, setDraftCategory] = useState('all');
    const [draftDatePreset, setDraftDatePreset] = useState('all');
    const [draftStartDate, setDraftStartDate] = useState('');
    const [draftEndDate, setDraftEndDate] = useState('');
    const [draftSearch, setDraftSearch] = useState('');

    const [categories, setCategories] = useState([]);
    const [data, setData] = useState({ transactions: [], totalIncome: 0, totalExpense: 0 });
    const [selectedReceipt, setSelectedReceipt] = useState(null);
    const [previewImageLoading, setPreviewImageLoading] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'success',
        isConfirmation: false,
        confirmText: 'OK',
        cancelText: 'Batal',
        onConfirm: () => {},
        onClose: null,
    });

    const showAlert = useCallback((title, message, type = 'success') => {
        const closeAlert = () => setAlertConfig((prev) => ({ ...prev, visible: false }));
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
            isConfirmation: false,
            confirmText: 'OK',
            cancelText: 'Batal',
            onConfirm: closeAlert,
            onClose: closeAlert,
        });
    }, []);

    const FINANCES_URL = `${API_URL}/admin/finances`;

    const computePresetDates = (preset) => {
        const now = new Date();
        const y = now.getFullYear();
        const m = now.getMonth();
        const pad = (n) => String(n).padStart(2, '0');

        if (preset === 'this_month') {
            const start = `${y}-${pad(m + 1)}-01`;
            const lastDay = new Date(y, m + 1, 0).getDate();
            const end = `${y}-${pad(m + 1)}-${pad(lastDay)}`;
            return { start, end };
        }
        if (preset === 'last_month') {
            const prevYear = m === 0 ? y - 1 : y;
            const prevMonth = m === 0 ? 11 : m - 1;
            const start = `${prevYear}-${pad(prevMonth + 1)}-01`;
            const lastDay = new Date(prevYear, prevMonth + 1, 0).getDate();
            const end = `${prevYear}-${pad(prevMonth + 1)}-${pad(lastDay)}`;
            return { start, end };
        }
        if (preset === 'this_year') {
            const start = `${y}-01-01`;
            const end = `${y}-12-31`;
            return { start, end };
        }
        return { start: '', end: '' };
    };

    const fetchData = useCallback(async () => {
        try {
            const params = {
                limit: 200,
                sort: 'desc',
            };
            if (filterType !== 'all') params.type = filterType;
            if (selectedCategory !== 'all') params.category = selectedCategory;
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;
            if (searchQuery.trim()) params.search = searchQuery.trim();

            const response = await api.get(FINANCES_URL, { params });

            const transList = Array.isArray(response.data?.data) ? response.data.data : [];

            const catSet = new Set();
            if (Array.isArray(response.data?.categories)) {
                response.data.categories.forEach((c) => catSet.add(c));
            }
            transList.forEach((t) => {
                if (t.category) catSet.add(t.category);
            });
            if (catSet.size > 0) {
                setCategories(Array.from(catSet));
            }

            setData({
                transactions: transList,
                totalIncome: response.data.income || 0,
                totalExpense: response.data.expense || 0,
            });
        } catch (error) {
            console.log('Error fetch finances:', error.response?.data || error.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [FINANCES_URL, filterType, selectedCategory, startDate, endDate, searchQuery]);

    useFocusEffect(
        useCallback(() => {
            fetchData();
        }, [fetchData])
    );

    const onRefresh = () => {
        setRefreshing(true);
        fetchData();
    };

    const handleDeleteItem = (item) => {
        const targetId = item.uuid || item.id_finance || item.id;
        if (!targetId) {
            return showAlert('Gagal', 'ID transaksi tidak valid.', 'error');
        }

        const itemLabel = item.description || item.title || item.category || 'transaksi ini';
        setAlertConfig({
            visible: true,
            title: 'Hapus Transaksi',
            message: `Apakah Anda yakin ingin menghapus catatan *${itemLabel}*? Tindakan ini tidak dapat dibatalkan.`,
            type: 'warning',
            isConfirmation: true,
            confirmText: 'Ya, Hapus',
            cancelText: 'Batal',
            onClose: () => setAlertConfig((prev) => ({ ...prev, visible: false })),
            onConfirm: async () => {
                setAlertConfig((prev) => ({ ...prev, visible: false }));
                setDeletingId(targetId);
                try {
                    await deleteFinanceTransaction(targetId);
                    await fetchData();
                    showAlert('Berhasil', 'Catatan transaksi berhasil dihapus.', 'success');
                } catch (error) {
                    console.log('Error delete finance:', error.response?.data || error.message);
                    if (error.response?.status === 401) {
                        await clearAuthSession();
                        router.replace('/');
                        return;
                    }
                    const msg = error.response?.data?.message || 'Terjadi kesalahan saat menghapus data transaksi.';
                    showAlert('Gagal', msg, 'error');
                } finally {
                    setDeletingId(null);
                }
            },
        });
    };

    const openFilterModal = () => {
        setDraftType(filterType);
        setDraftCategory(selectedCategory);
        setDraftDatePreset(datePreset);
        setDraftStartDate(startDate);
        setDraftEndDate(endDate);
        setDraftSearch(searchQuery);
        setFilterModalVisible(true);
    };

    const handleSelectPreset = (preset) => {
        setDraftDatePreset(preset);
        if (preset !== 'custom') {
            const { start, end } = computePresetDates(preset);
            setDraftStartDate(start);
            setDraftEndDate(end);
        }
    };

    const applyFilter = () => {
        setFilterType(draftType);
        setSelectedCategory(draftCategory);
        setDatePreset(draftDatePreset);
        setStartDate(draftStartDate);
        setEndDate(draftEndDate);
        setSearchQuery(draftSearch);
        setFilterModalVisible(false);
    };

    const resetDraftFilter = () => {
        setDraftType('all');
        setDraftCategory('all');
        setDraftDatePreset('all');
        setDraftStartDate('');
        setDraftEndDate('');
        setDraftSearch('');
    };

    const resetAllFilters = () => {
        setFilterType('all');
        setSelectedCategory('all');
        setDatePreset('all');
        setStartDate('');
        setEndDate('');
        setSearchQuery('');
    };

    const filteredTransactions = data.transactions.filter((item) => {
        if (filterType !== 'all' && item.type !== filterType) return false;
        if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
        if (startDate) {
            const itemDate = (item.transaction_date || '').split('T')[0];
            if (itemDate && itemDate < startDate) return false;
        }
        if (endDate) {
            const itemDate = (item.transaction_date || '').split('T')[0];
            if (itemDate && itemDate > endDate) return false;
        }
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase();
            const desc = (item.description || item.title || '').toLowerCase();
            const cat = (item.category || '').toLowerCase();
            if (!desc.includes(q) && !cat.includes(q)) return false;
        }
        return true;
    });

    const hasActiveFilter =
        selectedCategory !== 'all' ||
        datePreset !== 'all' ||
        !!startDate ||
        !!endDate ||
        !!searchQuery.trim();

    const displayIncome =
        hasActiveFilter || filterType !== 'all'
            ? filteredTransactions.filter((t) => t.type === 'income').reduce((sum, t) => sum + Number(t.amount || 0), 0)
            : data.totalIncome;

    const displayExpense =
        hasActiveFilter || filterType !== 'all'
            ? filteredTransactions.filter((t) => t.type === 'expense').reduce((sum, t) => sum + Number(t.amount || 0), 0)
            : data.totalExpense;

    const renderItem = ({ item }) => {
        const isIncome = item.type === 'income';
        const targetId = item.uuid || item.id_finance || item.id;
        const rawReceipt =
            item.receipt_url ||
            item.receipt_file ||
            item.receipt_path ||
            item.payment?.receipt_file ||
            item.payment?.proof_of_payment ||
            item.payment?.receipt_path ||
            item.payment?.receipt_url;
        const receiptUri = getStorageUrl(rawReceipt);
        const hasReceipt = Boolean(receiptUri);

        return (
            <Card className="mb-3" asChild>
                <TouchableOpacity
                    onPress={() => {
                        if (targetId) {
                            router.push(`/admin/finances/${targetId}`);
                        }
                    }}
                    activeOpacity={0.8}
                >
                    <CardContent className="flex-row items-center p-3.5 pt-3.5">
                        <View
                            className={`mr-3 h-10 w-1.5 rounded-full ${
                                isIncome ? 'bg-success' : 'bg-destructive'
                            }`}
                        />
                        <View className="flex-1 pr-2">
                            <Text className="text-sm font-bold text-foreground" numberOfLines={1}>
                                {item.description || item.title || 'Transaksi Keuangan'}
                            </Text>
                            <View className="mt-1 flex-row flex-wrap items-center gap-1.5">
                                <Text className="text-[11px] text-muted-foreground">
                                    {item.category || 'Umum'} • {formatDate(item.transaction_date)}
                                </Text>
                                {hasReceipt && (
                                    <Badge variant="softSuccess" className="gap-1 px-2 py-0.5">
                                        <Ionicons name="receipt-outline" size={10} color={uiColors.successDark} />
                                        <Text className="text-[10px]">Bukti</Text>
                                    </Badge>
                                )}
                            </View>
                        </View>

                        <Text
                            className={`mr-2 text-xs font-extrabold ${
                                isIncome ? 'text-success' : 'text-destructive'
                            }`}
                        >
                            {isIncome ? '+' : '-'} {formatRupiah(item.amount)}
                        </Text>

                        <View className="flex-row items-center gap-1">
                            {hasReceipt && (
                                <TouchableOpacity
                                    className="h-8 w-8 items-center justify-center rounded-lg bg-emerald-50"
                                    onPress={() => {
                                        if (receiptUri.toLowerCase().includes('.pdf')) {
                                            Linking.openURL(receiptUri).catch(() => {});
                                        } else {
                                            const rawFile = item.receipt_file || item.payment?.receipt_file;
                                            setSelectedReceipt({
                                                invoice_number: item.payment?.invoice_number || `INV-${item.id_finance || item.id || ''}`,
                                                file_url: receiptUri,
                                                fallback_url: getFallbackStorageUrl(rawFile),
                                            });
                                        }
                                    }}
                                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                                >
                                    <Ionicons name="receipt-outline" size={16} color={uiColors.successDark} />
                                </TouchableOpacity>
                            )}

                            <TouchableOpacity
                                className="h-8 w-8 items-center justify-center rounded-lg bg-accent"
                                onPress={(e) => {
                                    e.stopPropagation();
                                    if (targetId) {
                                        router.push(`/admin/finances/edit/${targetId}`);
                                    }
                                }}
                                hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                            >
                                <Ionicons name="create-outline" size={16} color={uiColors.primary} />
                            </TouchableOpacity>

                            <TouchableOpacity
                                className={`h-8 w-8 items-center justify-center rounded-lg bg-red-50 ${
                                    deletingId === targetId ? 'opacity-60' : ''
                                }`}
                                onPress={(e) => {
                                    e.stopPropagation();
                                    handleDeleteItem(item);
                                }}
                                disabled={Boolean(deletingId)}
                                hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                            >
                                {deletingId === targetId ? (
                                    <ActivityIndicator size="small" color={uiColors.destructive} />
                                ) : (
                                    <Ionicons name="trash-outline" size={16} color={uiColors.destructive} />
                                )}
                            </TouchableOpacity>
                        </View>
                    </CardContent>
                </TouchableOpacity>
            </Card>
        );
    };

    if (loading) {
        return (
            <LoadingScreen
                title="Laporan Keuangan"
                message="Menyiapkan data kas dan transaksi..."
                icon="wallet-outline"
            />
        );
    }

    return (
        <View className="flex-1 bg-background">
            <StatusBar barStyle="light-content" translucent backgroundColor="#0f172a" />

            <LinearGradient
                colors={['#0f172a', '#1e293b', '#1e3a8a']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ paddingTop: insets.top + 16 }}
                className="rounded-b-[28px] px-5 pb-5"
            >
                <View className="mb-4 flex-row items-center justify-between">
                    <TouchableOpacity
                        onPress={() => router.back()}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                        className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
                    >
                        <Ionicons name="chevron-back" size={22} color="#ffffff" />
                    </TouchableOpacity>
                    <Text className="text-lg font-bold text-white">Laporan Keuangan</Text>
                    <View className="flex-row gap-2">
                        <TouchableOpacity
                            onPress={openFilterModal}
                            className="relative h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
                        >
                            <Ionicons name="options-outline" size={20} color="#ffffff" />
                            {hasActiveFilter && (
                                <View className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border border-navy bg-amber-400" />
                            )}
                        </TouchableOpacity>
                        <TouchableOpacity
                            onPress={() => router.push('/admin/finances/create')}
                            className="h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/15"
                        >
                            <Ionicons name="add" size={22} color="#ffffff" />
                        </TouchableOpacity>
                    </View>
                </View>

                <View className="mb-4 flex-row gap-3">
                    <View className="flex-1 rounded-2xl bg-white p-3.5 shadow-sm">
                        <View className="mb-1.5 h-7 w-7 items-center justify-center rounded-lg bg-emerald-50">
                            <Ionicons name="arrow-down" size={16} color={uiColors.success} />
                        </View>
                        <Text className="text-[11px] font-medium text-muted-foreground">Pemasukan</Text>
                        <Text className="mt-0.5 text-sm font-extrabold text-success" numberOfLines={1}>
                            {formatRupiah(displayIncome)}
                        </Text>
                    </View>

                    <View className="flex-1 rounded-2xl bg-white p-3.5 shadow-sm">
                        <View className="mb-1.5 h-7 w-7 items-center justify-center rounded-lg bg-red-50">
                            <Ionicons name="arrow-up" size={16} color={uiColors.destructive} />
                        </View>
                        <Text className="text-[11px] font-medium text-muted-foreground">Pengeluaran</Text>
                        <Text className="mt-0.5 text-sm font-extrabold text-destructive" numberOfLines={1}>
                            {formatRupiah(displayExpense)}
                        </Text>
                    </View>
                </View>

                <View className="flex-row gap-2">
                    {[
                        { key: 'all', label: 'Semua' },
                        { key: 'income', label: 'Pemasukan' },
                        { key: 'expense', label: 'Pengeluaran' },
                    ].map((tab) => {
                        const active = filterType === tab.key;
                        return (
                            <TouchableOpacity
                                key={tab.key}
                                className={`flex-1 items-center rounded-xl py-2 ${
                                    active ? 'bg-white' : 'bg-white/15'
                                }`}
                                onPress={() => setFilterType(tab.key)}
                            >
                                <Text className={`text-xs font-bold ${active ? 'text-navy' : 'text-white'}`}>
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </LinearGradient>

            {hasActiveFilter && (
                <View className="border-b border-border bg-card px-4 py-2.5">
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
                        {selectedCategory !== 'all' && (
                            <Badge variant="softPrimary" className="gap-1.5">
                                <Ionicons name="pricetag-outline" size={12} color={uiColors.navyRoyal} />
                                <Text>{selectedCategory}</Text>
                                <TouchableOpacity onPress={() => setSelectedCategory('all')}>
                                    <Ionicons name="close-circle" size={14} color={uiColors.navyRoyal} />
                                </TouchableOpacity>
                            </Badge>
                        )}
                        {datePreset !== 'all' && (
                            <Badge variant="softPrimary" className="gap-1.5">
                                <Ionicons name="calendar-outline" size={12} color={uiColors.navyRoyal} />
                                <Text>
                                    {datePreset === 'this_month'
                                        ? 'Bulan Ini'
                                        : datePreset === 'last_month'
                                        ? 'Bulan Lalu'
                                        : datePreset === 'this_year'
                                        ? 'Tahun Ini'
                                        : `${startDate || 'Awal'} s/d ${endDate || 'Kini'}`}
                                </Text>
                                <TouchableOpacity onPress={() => { setDatePreset('all'); setStartDate(''); setEndDate(''); }}>
                                    <Ionicons name="close-circle" size={14} color={uiColors.navyRoyal} />
                                </TouchableOpacity>
                            </Badge>
                        )}
                        {searchQuery.trim() !== '' && (
                            <Badge variant="softPrimary" className="gap-1.5">
                                <Ionicons name="search-outline" size={12} color={uiColors.navyRoyal} />
                                <Text>{`"${searchQuery}"`}</Text>
                                <TouchableOpacity onPress={() => setSearchQuery('')}>
                                    <Ionicons name="close-circle" size={14} color={uiColors.navyRoyal} />
                                </TouchableOpacity>
                            </Badge>
                        )}
                        <TouchableOpacity onPress={resetAllFilters} className="rounded-full bg-red-50 px-3 py-1">
                            <Text className="text-xs font-bold text-destructive">Reset Filter</Text>
                        </TouchableOpacity>
                    </ScrollView>
                </View>
            )}

            <FlatList
                data={filteredTransactions}
                keyExtractor={(item) => (item.uuid || item.id_finance || item.id || Math.random()).toString()}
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
                        <Ionicons name="file-tray-outline" size={56} color={uiColors.input} />
                        <Text className="mt-3 text-lg font-bold text-foreground">Belum Ada Transaksi</Text>
                        <Text className="mt-1.5 max-w-[280px] text-center text-sm text-muted-foreground">
                            {hasActiveFilter
                                ? 'Tidak ditemukan transaksi yang cocok dengan filter Anda.'
                                : 'Belum ada catatan transaksi keuangan pada kategori ini.'}
                        </Text>
                        {hasActiveFilter && (
                            <Button variant="secondary" size="sm" className="mt-4" onPress={resetAllFilters}>
                                <Text className="font-bold text-secondary-foreground">Hapus Filter</Text>
                            </Button>
                        )}
                    </View>
                }
            />

            <SmoothModal
                visible={filterModalVisible}
                onClose={() => setFilterModalVisible(false)}
                type="bottom"
                contentStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: insets.bottom + 16, maxHeight: '85%' }}
            >
                <View className="mb-3 flex-row items-center justify-between pt-2">
                    <Text className="text-lg font-bold text-foreground">Filter Laporan Keuangan</Text>
                    <TouchableOpacity onPress={() => setFilterModalVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                        <Ionicons name="close" size={24} color={uiColors.mutedForeground} />
                    </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                    <View className="mb-4">
                        <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Tipe Transaksi
                        </Text>
                        <View className="flex-row flex-wrap gap-2">
                            {[
                                { key: 'all', label: 'Semua Tipe' },
                                { key: 'income', label: 'Pemasukan' },
                                { key: 'expense', label: 'Pengeluaran' },
                            ].map((t) => (
                                <TouchableOpacity
                                    key={t.key}
                                    className={`rounded-xl border px-3.5 py-2 ${
                                        draftType === t.key ? 'border-primary bg-primary' : 'border-border bg-secondary'
                                    }`}
                                    onPress={() => setDraftType(t.key)}
                                >
                                    <Text className={`text-xs font-bold ${draftType === t.key ? 'text-white' : 'text-secondary-foreground'}`}>
                                        {t.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    <View className="mb-4">
                        <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Periode Waktu
                        </Text>
                        <View className="flex-row flex-wrap gap-2">
                            {[
                                { key: 'all', label: 'Semua Waktu' },
                                { key: 'this_month', label: 'Bulan Ini' },
                                { key: 'last_month', label: 'Bulan Lalu' },
                                { key: 'this_year', label: 'Tahun Ini' },
                                { key: 'custom', label: 'Kustom Tanggal' },
                            ].map((p) => (
                                <TouchableOpacity
                                    key={p.key}
                                    className={`rounded-xl border px-3.5 py-2 ${
                                        draftDatePreset === p.key ? 'border-primary bg-primary' : 'border-border bg-secondary'
                                    }`}
                                    onPress={() => handleSelectPreset(p.key)}
                                >
                                    <Text className={`text-xs font-bold ${draftDatePreset === p.key ? 'text-white' : 'text-secondary-foreground'}`}>
                                        {p.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        {(draftDatePreset === 'custom' || draftStartDate || draftEndDate) && (
                            <View className="mt-3 flex-row gap-3">
                                <View className="flex-1">
                                    <Text className="mb-1 text-[11px] font-medium text-muted-foreground">Mulai (YYYY-MM-DD)</Text>
                                    <Input
                                        className="h-10 bg-background text-xs"
                                        placeholder="2026-01-01"
                                        value={draftStartDate}
                                        onChangeText={(v) => {
                                            setDraftStartDate(v);
                                            setDraftDatePreset('custom');
                                        }}
                                    />
                                </View>
                                <View className="flex-1">
                                    <Text className="mb-1 text-[11px] font-medium text-muted-foreground">Selesai (YYYY-MM-DD)</Text>
                                    <Input
                                        className="h-10 bg-background text-xs"
                                        placeholder="2026-12-31"
                                        value={draftEndDate}
                                        onChangeText={(v) => {
                                            setDraftEndDate(v);
                                            setDraftDatePreset('custom');
                                        }}
                                    />
                                </View>
                            </View>
                        )}
                    </View>

                    {categories.length > 0 && (
                        <View className="mb-4">
                            <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                                Kategori
                            </Text>
                            <View className="flex-row flex-wrap gap-2">
                                <TouchableOpacity
                                    className={`rounded-xl border px-3.5 py-2 ${
                                        draftCategory === 'all' ? 'border-primary bg-primary' : 'border-border bg-secondary'
                                    }`}
                                    onPress={() => setDraftCategory('all')}
                                >
                                    <Text className={`text-xs font-bold ${draftCategory === 'all' ? 'text-white' : 'text-secondary-foreground'}`}>
                                        Semua Kategori
                                    </Text>
                                </TouchableOpacity>
                                {categories.map((cat) => (
                                    <TouchableOpacity
                                        key={cat}
                                        className={`rounded-xl border px-3.5 py-2 ${
                                            draftCategory === cat ? 'border-primary bg-primary' : 'border-border bg-secondary'
                                        }`}
                                        onPress={() => setDraftCategory(cat)}
                                    >
                                        <Text className={`text-xs font-bold ${draftCategory === cat ? 'text-white' : 'text-secondary-foreground'}`}>
                                            {cat}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    )}

                    <View className="mb-4">
                        <Text className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            Cari Keterangan / Deskripsi
                        </Text>
                        <View className="flex-row items-center rounded-xl border border-input bg-background px-3">
                            <Ionicons name="search-outline" size={18} color={uiColors.subtleForeground} />
                            <TextInput
                                className="ml-2 h-11 flex-1 text-sm text-foreground"
                                placeholder="Cari transaksi..."
                                placeholderTextColor={uiColors.subtleForeground}
                                value={draftSearch}
                                onChangeText={setDraftSearch}
                            />
                            {draftSearch ? (
                                <TouchableOpacity onPress={() => setDraftSearch('')}>
                                    <Ionicons name="close-circle" size={18} color={uiColors.subtleForeground} />
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>
                </ScrollView>

                <View className="mt-2 flex-row gap-3">
                    <Button variant="secondary" className="flex-1" onPress={resetDraftFilter}>
                        <Text className="font-bold text-secondary-foreground">Reset</Text>
                    </Button>
                    <Button variant="navy" className="flex-[1.5]" onPress={applyFilter}>
                        <Text className="font-bold text-white">Terapkan Filter</Text>
                    </Button>
                </View>
            </SmoothModal>

            <SmoothModal
                visible={Boolean(selectedReceipt)}
                onClose={() => setSelectedReceipt(null)}
                type="center"
                contentStyle={{ padding: 18, maxWidth: 440, borderRadius: 22 }}
            >
                <View className="mb-3 flex-row items-start justify-between">
                    <View className="flex-1 pr-2">
                        <Badge variant="softPrimary" className="mb-1.5 self-start px-2.5 py-0.5">
                            <Text className="text-[10px]">Serrata Kost</Text>
                        </Badge>
                        <View className="flex-row items-center gap-2">
                            <Text className="text-base font-bold text-foreground">Detail Kwitansi</Text>
                            <Badge variant="muted" className="px-2 py-0.5">
                                <Text className="text-[10px]">{selectedReceipt?.invoice_number}</Text>
                            </Badge>
                        </View>
                    </View>
                    <TouchableOpacity
                        onPress={() => setSelectedReceipt(null)}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <Ionicons name="close" size={24} color={uiColors.subtleForeground} />
                    </TouchableOpacity>
                </View>

                <View className="mb-4 h-80 overflow-hidden rounded-2xl border border-dashed border-input bg-secondary/40 p-2">
                    {selectedReceipt?.file_url ? (
                        <View className="flex-1 items-center justify-center">
                            <Image
                                source={{ uri: selectedReceipt.file_url }}
                                className="h-full w-full"
                                resizeMode="contain"
                                onLoadStart={() => setPreviewImageLoading(true)}
                                onLoadEnd={() => setPreviewImageLoading(false)}
                                onError={() => {
                                    setPreviewImageLoading(false);
                                    if (selectedReceipt.fallback_url && selectedReceipt.file_url !== selectedReceipt.fallback_url) {
                                        setSelectedReceipt((prev) => ({ ...prev, file_url: prev.fallback_url }));
                                    }
                                }}
                            />
                            {previewImageLoading && (
                                <View className="absolute inset-0 items-center justify-center bg-white/70">
                                    <ActivityIndicator size="large" color={uiColors.primary} />
                                </View>
                            )}
                        </View>
                    ) : null}
                </View>

                <View className="flex-row gap-2.5">
                    <Button
                        className="flex-[1.5] gap-1.5"
                        onPress={() => selectedReceipt?.file_url && Linking.openURL(selectedReceipt.file_url).catch(() => {})}
                    >
                        <Ionicons name="download-outline" size={16} color="#ffffff" />
                        <Text className="text-xs font-bold text-white">Download Kwitansi</Text>
                    </Button>
                    <Button variant="secondary" className="flex-1" onPress={() => setSelectedReceipt(null)}>
                        <Text className="text-xs font-semibold text-secondary-foreground">Tutup</Text>
                    </Button>
                </View>
            </SmoothModal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                isConfirmation={alertConfig.isConfirmation}
                confirmText={alertConfig.confirmText}
                cancelText={alertConfig.cancelText}
                onClose={alertConfig.onClose || (() => setAlertConfig((prev) => ({ ...prev, visible: false })))}
                onConfirm={alertConfig.onConfirm}
            />
        </View>
    );
}
