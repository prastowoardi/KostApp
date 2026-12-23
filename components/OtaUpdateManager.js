import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    AppState,
    Linking,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import GlobalAlert from './GlobalAlert';
import SmoothModal from './SmoothModal';
import * as FileSystem from 'expo-file-system/legacy';
import {
    checkForApkUpdateAsync,
    createApkDownloadTask,
    formatBytes,
    getInstalledAppMeta,
    installDownloadedApkAsync,
    isTrustedApkUrl,
} from '../helpers/apkUpdater';
import {
    canUseOtaUpdates,
    checkForOtaUpdateAsync,
    fetchOtaUpdateAsync,
    getAppVersionLabel,
    getOtaRuntimeInfo,
    registerOtaCheckListener,
    reloadWithOtaUpdateAsync,
} from '../helpers/otaHelper';

const AUTO_CHECK_COOLDOWN_MS = 5 * 60 * 1000;

export default function OtaUpdateManager() {
    // 'idle' | 'checking' | 'downloading' | 'ready' | 'reloading' | 'apk_available' | 'apk_downloading' | 'apk_downloaded'
    const [phase, setPhase] = useState('idle');
    const [downloadedManifest, setDownloadedManifest] = useState(null);
    const [apkInfo, setApkInfo] = useState(null); // { release, forceUpdate, installed }
    const [apkProgress, setApkProgress] = useState({ progress: 0, writtenBytes: 0, totalBytes: 0 });
    const [downloadedApkUri, setDownloadedApkUri] = useState(null);
    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        title: '',
        message: '',
        type: 'info',
    });

    const isRunningRef = useRef(false);
    const lastAutoCheckRef = useRef(0);
    const dismissedUpdateIdRef = useRef(null);
    const dismissedApkKeyRef = useRef(null);
    const readyUpdateRef = useRef(null);
    const downloadTaskRef = useRef(null);
    const downloadCancelledRef = useRef(false);
    const downloadInFlightRef = useRef(false);
    const downloadIdRef = useRef(0);
    const phaseRef = useRef('idle');
    const unmountedRef = useRef(false);
    phaseRef.current = phase;

    const showAlert = useCallback((title, message, type = 'info') => {
        setAlertConfig({
            visible: true,
            title,
            message,
            type,
        });
    }, []);

    const runUpdateFlow = useCallback(async ({ manual = false } = {}) => {
        if (isRunningRef.current) return;
        if (['apk_downloading', 'apk_downloaded', 'reloading'].includes(phaseRef.current)) return;

        if (manual && readyUpdateRef.current) {
            if (Platform.OS === 'android') {
                try {
                    const apkCheck = await checkForApkUpdateAsync();
                    if (apkCheck?.available && apkCheck.release) {
                        setApkInfo(apkCheck);
                        setPhase('apk_available');
                        return;
                    }
                } catch {
                    // Fallback to cached ready OTA modal below
                }
            }
            setDownloadedManifest(readyUpdateRef.current);
            setPhase('ready');
            return;
        }

        if (!manual) {
            const now = Date.now();
            if (now - lastAutoCheckRef.current < AUTO_CHECK_COOLDOWN_MS) return;
            lastAutoCheckRef.current = now;
        }

        isRunningRef.current = true;
        if (manual) {
            setPhase('checking');
        }

        try {
            // 1. Check for newer Android APK release from backend (if configured)
            if (Platform.OS === 'android') {
                try {
                    const apkCheck = await checkForApkUpdateAsync();
                    if (apkCheck?.available && apkCheck.release) {
                        const releaseKey = String(apkCheck.release.version_code || apkCheck.release.version);
                        if (manual || apkCheck.forceUpdate || dismissedApkKeyRef.current !== releaseKey) {
                            setApkInfo(apkCheck);
                            setPhase('apk_available');
                            return;
                        }
                    }
                } catch (apkError) {
                    // Do not block OTA checks if /app-version endpoint isn't deployed or reachable
                    console.log('APK version check skipped:', apkError?.message || apkError);
                }
            }

            // 2. Check for JS OTA update via Expo Updates
            if (!manual && !canUseOtaUpdates()) {
                return;
            }

            const checkResult = await checkForOtaUpdateAsync();

            if (checkResult.status === 'unsupported') {
                setPhase('idle');
                if (manual) {
                    const appVersion = getAppVersionLabel();
                    const installed = getInstalledAppMeta();
                    const runtimeInfo = getOtaRuntimeInfo();
                    const msg = checkResult.reason === 'web'
                        ? 'Update otomatis tidak digunakan pada versi web. Muat ulang browser untuk mendapatkan versi terbaru.'
                        : `Aplikasi berada di versi *v${installed.versionName || appVersion}* (Runtime *${runtimeInfo.runtimeVersion || '1.0.0'}*). Tidak ada APK baru, dan OTA hanya aktif pada build rilis.`;
                    showAlert('Info Pembaruan', msg, 'info');
                }
                return;
            }

            if (checkResult.status === 'no-channel') {
                setPhase('idle');
                if (manual) {
                    const appVersion = getAppVersionLabel();
                    showAlert(
                        'Belum Ada Rilis OTA',
                        `Aplikasi Serrata Kost *v${appVersion}* aktif, namun belum ada update OTA yang tersedia saat ini.`,
                        'info'
                    );
                }
                return;
            }

            if (checkResult.status === 'up-to-date') {
                setPhase('idle');
                if (manual) {
                    const appVersion = getAppVersionLabel();
                    showAlert(
                        'Sudah Versi Terbaru',
                        `Aplikasi Serrata Kost *v${appVersion}* sudah menggunakan pembaruan terbaru.`,
                        'success'
                    );
                }
                return;
            }

            if (manual) {
                setPhase('downloading');
            }

            const fetchResult = await fetchOtaUpdateAsync();
            if (fetchResult.isNew) {
                const manifest = fetchResult.manifest || checkResult.manifest || null;
                const updateId = manifest?.id || 'pending';
                readyUpdateRef.current = manifest;

                if (!manual && dismissedUpdateIdRef.current === updateId) {
                    setPhase('idle');
                    return;
                }

                setDownloadedManifest(manifest);
                setPhase('ready');
            } else {
                setPhase('idle');
                if (manual) {
                    const appVersion = getAppVersionLabel();
                    showAlert(
                        'Sudah Versi Terbaru',
                        `Aplikasi Serrata Kost *v${appVersion}* sudah menggunakan pembaruan terbaru.`,
                        'success'
                    );
                }
            }
        } catch (error) {
            console.log('OTA Update check error:', error?.message || error);
            setPhase('idle');
            if (manual) {
                showAlert(
                    'Gagal Memeriksa',
                    'Tidak dapat terhubung ke server pembaruan. Periksa koneksi internet Anda lalu coba lagi.',
                    'error'
                );
            }
        } finally {
            isRunningRef.current = false;
        }
    }, [showAlert]);

    useEffect(() => {
        if (Platform.OS === 'web') return;

        const initialTimer = setTimeout(() => {
            runUpdateFlow({ manual: false });
        }, 1500);

        const appStateSub = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                runUpdateFlow({ manual: false });
            }
        });

        const unsubscribeManual = registerOtaCheckListener(() => {
            runUpdateFlow({ manual: true });
        });

        return () => {
            unmountedRef.current = true;
            clearTimeout(initialTimer);
            appStateSub.remove();
            unsubscribeManual();
            downloadIdRef.current += 1;
            downloadCancelledRef.current = true;
            downloadInFlightRef.current = false;
            downloadTaskRef.current?.cancelAsync?.().catch(() => {});
            downloadTaskRef.current = null;
        };
    }, [runUpdateFlow]);

    const handleDismissReady = () => {
        if (downloadedManifest?.id) {
            dismissedUpdateIdRef.current = downloadedManifest.id;
        }
        setPhase('idle');
    };

    const handleApplyOtaUpdate = async () => {
        setPhase('reloading');
        try {
            await reloadWithOtaUpdateAsync();
        } catch (error) {
            console.log('OTA reload error:', error?.message || error);
            setPhase('idle');
            showAlert(
                'Gagal Memuat Ulang',
                'Pembaruan sudah tersimpan dan akan otomatis aktif saat aplikasi dibuka kembali.',
                'warning'
            );
        }
    };

    const handleDismissApk = () => {
        if (apkInfo?.forceUpdate) return;
        const releaseKey = String(apkInfo?.release?.version_code || apkInfo?.release?.version || '');
        if (releaseKey) {
            dismissedApkKeyRef.current = releaseKey;
        }
        setPhase('idle');
    };

    const handleDownloadAndInstallApk = async () => {
        const apkUrl = apkInfo?.release?.apk_url;
        if (!apkUrl || downloadInFlightRef.current) return;

        if (!isTrustedApkUrl(apkUrl)) {
            showAlert(
                'URL Tidak Valid',
                'Tautan pembaruan APK tidak menggunakan HTTPS atau berasal dari sumber yang tidak tepercaya.',
                'error'
            );
            return;
        }

        downloadInFlightRef.current = true;
        const myDownloadId = ++downloadIdRef.current;
        downloadCancelledRef.current = false;
        setApkProgress({
            progress: 0,
            writtenBytes: 0,
            totalBytes: Number(apkInfo?.release?.file_size || 0),
        });
        setPhase('apk_downloading');

        try {
            const { downloadResumable } = await createApkDownloadTask(apkUrl, (prog) => {
                if (downloadCancelledRef.current || downloadIdRef.current !== myDownloadId) return;
                setApkProgress((prev) => ({
                    progress: prog.progress,
                    writtenBytes: prog.writtenBytes,
                    totalBytes: prog.totalBytes || prev.totalBytes,
                }));
            });

            if (downloadCancelledRef.current || downloadIdRef.current !== myDownloadId) {
                return;
            }

            downloadTaskRef.current = downloadResumable;
            const result = await downloadResumable.downloadAsync();
            if (downloadIdRef.current === myDownloadId) {
                downloadTaskRef.current = null;
            }

            if (downloadCancelledRef.current || unmountedRef.current || downloadIdRef.current !== myDownloadId || !result?.uri) {
                if (!unmountedRef.current && downloadIdRef.current === myDownloadId) setPhase('idle');
                return;
            }

            if (typeof result.status === 'number' && (result.status < 200 || result.status >= 300)) {
                await FileSystem.deleteAsync(result.uri, { idempotent: true }).catch(() => {});
                throw new Error(`HTTP ${result.status}`);
            }

            if (unmountedRef.current || downloadIdRef.current !== myDownloadId) return;
            setDownloadedApkUri(result.uri);
            setPhase('apk_downloaded');

            await installDownloadedApkAsync(result.uri);
        } catch (error) {
            if (downloadIdRef.current === myDownloadId) {
                downloadTaskRef.current = null;
            }
            if (downloadCancelledRef.current || downloadIdRef.current !== myDownloadId) {
                if (downloadIdRef.current === myDownloadId) setPhase('idle');
                return;
            }
            console.log('APK download/install error:', error?.message || error);
            setPhase('apk_available');
            showAlert(
                'Gagal Mengunduh APK',
                'Terjadi kendala saat mengunduh atau membuka installer APK. Anda dapat mencoba lagi atau mengunduh lewat browser.',
                'error'
            );
        } finally {
            if (downloadIdRef.current === myDownloadId) {
                downloadInFlightRef.current = false;
            }
        }
    };

    const handleCancelApkDownload = async () => {
        if (apkInfo?.forceUpdate) return;
        downloadIdRef.current += 1;
        downloadCancelledRef.current = true;
        downloadInFlightRef.current = false;
        const activeTask = downloadTaskRef.current;
        downloadTaskRef.current = null;
        try {
            await activeTask?.cancelAsync?.();
        } catch {
            // Ignore cancel cleanup errors
        }
        setPhase('idle');
    };

    const handleRetryInstallApk = async () => {
        if (!downloadedApkUri) return;
        try {
            await installDownloadedApkAsync(downloadedApkUri);
        } catch (error) {
            console.log('APK re-launch installer error:', error?.message || error);
            const fallbackUrl = apkInfo?.release?.apk_url;
            if (fallbackUrl && isTrustedApkUrl(fallbackUrl)) {
                Linking.openURL(fallbackUrl).catch(() => {});
            }
        }
    };

    const isProgressPhase = phase === 'checking' || phase === 'downloading' || phase === 'reloading';
    const isForcedApk = Boolean(apkInfo?.forceUpdate);
    const canDismissModal =
        phase === 'ready' ||
        (phase === 'apk_available' && !isForcedApk) ||
        (phase === 'apk_downloaded' && !isForcedApk);

    const handleModalClose = () => {
        if (phase === 'ready') handleDismissReady();
        else if (phase === 'apk_available' || phase === 'apk_downloaded') handleDismissApk();
    };

    const releaseIdShort = downloadedManifest?.id ? downloadedManifest.id.slice(0, 8).toUpperCase() : null;
    const progressPercent = Math.round((apkProgress.progress || 0) * 100);

    return (
        <>
            <SmoothModal
                visible={phase !== 'idle'}
                onClose={canDismissModal ? handleModalClose : () => {}}
                dismissOnBackdrop={canDismissModal}
                type="center"
                contentStyle={styles.modalCard}
            >
                {isProgressPhase ? (
                    <View style={styles.centerContent}>
                        <View style={styles.progressIconWrap}>
                            <ActivityIndicator size="large" color="#1e3a8a" />
                        </View>
                        <Text style={styles.title}>
                            {phase === 'checking'
                                ? 'Memeriksa Pembaruan'
                                : phase === 'downloading'
                                ? 'Mengunduh Pembaruan'
                                : 'Menerapkan Pembaruan'}
                        </Text>
                        <Text style={styles.message}>
                            {phase === 'checking'
                                ? 'Menghubungi server update Serrata Kost...'
                                : phase === 'downloading'
                                ? 'Sedang mengunduh pembaruan terbaru di latar belakang...'
                                : 'Memuat ulang aplikasi ke versi terbaru...'}
                        </Text>
                    </View>
                ) : phase === 'apk_available' ? (
                    <View style={styles.centerContent}>
                        <View style={styles.apkIconWrap}>
                            <Ionicons name="cloud-download" size={40} color="#2563eb" />
                        </View>
                        <Text style={styles.title}>Update Aplikasi Tersedia</Text>
                        <Text style={styles.message}>
                            Versi terbaru Serrata Kost (<Text style={styles.boldText}>v{apkInfo?.release?.version}</Text>) sudah tersedia untuk diunduh dan dipasang langsung.
                        </Text>

                        {apkInfo?.release?.changelog ? (
                            <View style={styles.changelogBox}>
                                <Text style={styles.changelogLabel}>Catatan Pembaruan:</Text>
                                <Text style={styles.changelogText}>{apkInfo.release.changelog}</Text>
                            </View>
                        ) : null}

                        <View style={styles.metaBadge}>
                            <Ionicons name="phone-portrait-outline" size={13} color="#1e3a8a" />
                            <Text style={styles.metaBadgeText}>
                                v{apkInfo?.installed?.versionName || '1.0.0'} ➜ v{apkInfo?.release?.version}
                                {apkInfo?.release?.file_size ? ` • ${formatBytes(apkInfo.release.file_size)}` : ''}
                            </Text>
                        </View>

                        <View style={styles.buttonRow}>
                            {!isForcedApk ? (
                                <TouchableOpacity
                                    style={styles.laterBtn}
                                    onPress={handleDismissApk}
                                    activeOpacity={0.75}
                                >
                                    <Text style={styles.laterBtnText}>Nanti</Text>
                                </TouchableOpacity>
                            ) : null}
                            <TouchableOpacity
                                style={styles.reloadBtn}
                                onPress={handleDownloadAndInstallApk}
                                activeOpacity={0.8}
                            >
                                <Ionicons name="download-outline" size={16} color="#ffffff" />
                                <Text style={styles.reloadBtnText}>Unduh & Pasang</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : phase === 'apk_downloading' ? (
                    <View style={styles.centerContent}>
                        <View style={styles.progressIconWrap}>
                            <ActivityIndicator size="large" color="#1e3a8a" />
                        </View>
                        <Text style={styles.title}>Mengunduh APK Terbaru</Text>
                        <Text style={styles.message}>
                            Mohon tunggu sebentar, installer APK sedang diunduh ke perangkat Anda.
                        </Text>

                        <View style={styles.progressBarWrap}>
                            <View style={styles.progressBarTrack}>
                                <View style={[styles.progressBarFill, { width: `${progressPercent}%` }]} />
                            </View>
                            <View style={styles.progressStatsRow}>
                                <Text style={styles.progressStatText}>
                                    {formatBytes(apkProgress.writtenBytes)}
                                    {apkProgress.totalBytes > 0 ? ` / ${formatBytes(apkProgress.totalBytes)}` : ''}
                                </Text>
                                <Text style={styles.progressPercentText}>{progressPercent}%</Text>
                            </View>
                        </View>

                        {!isForcedApk ? (
                            <TouchableOpacity
                                style={[styles.laterBtn, { width: '100%' }]}
                                onPress={handleCancelApkDownload}
                                activeOpacity={0.75}
                            >
                                <Text style={styles.laterBtnText}>Batalkan</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : phase === 'apk_downloaded' ? (
                    <View style={styles.centerContent}>
                        <View style={styles.readyIconWrap}>
                            <Ionicons name="checkmark-circle" size={42} color="#10b981" />
                        </View>
                        <Text style={styles.title}>APK Siap Dipasang</Text>
                        <Text style={styles.message}>
                            File update <Text style={styles.boldText}>v{apkInfo?.release?.version}</Text> selesai diunduh. Jika jendela pemasangan belum muncul, izinkan instalasi aplikasi lalu ketuk Pasang Sekarang.
                        </Text>

                        <View style={styles.buttonRow}>
                            {!isForcedApk ? (
                                <TouchableOpacity
                                    style={styles.laterBtn}
                                    onPress={handleDismissApk}
                                    activeOpacity={0.75}
                                >
                                    <Text style={styles.laterBtnText}>Tutup</Text>
                                </TouchableOpacity>
                            ) : null}
                            <TouchableOpacity
                                style={styles.reloadBtn}
                                onPress={handleRetryInstallApk}
                                activeOpacity={0.8}
                            >
                                <Ionicons name="construct-outline" size={16} color="#ffffff" />
                                <Text style={styles.reloadBtnText}>Pasang Sekarang</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : (
                    <View style={styles.centerContent}>
                        <View style={styles.readyIconWrap}>
                            <Ionicons name="cloud-done" size={42} color="#10b981" />
                        </View>
                        <Text style={styles.title}>Pembaruan Siap Diterapkan</Text>
                        <Text style={styles.message}>
                            Versi terbaru Serrata Kost telah berhasil diunduh. Muat ulang aplikasi sekarang agar fitur dan perbaikan terbaru langsung aktif.
                        </Text>

                        {releaseIdShort ? (
                            <View style={styles.metaBadge}>
                                <Ionicons name="sparkles-outline" size={13} color="#1e3a8a" />
                                <Text style={styles.metaBadgeText}>Build OTA #{releaseIdShort}</Text>
                            </View>
                        ) : null}

                        <View style={styles.buttonRow}>
                            <TouchableOpacity
                                style={styles.laterBtn}
                                onPress={handleDismissReady}
                                activeOpacity={0.75}
                            >
                                <Text style={styles.laterBtnText}>Nanti</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.reloadBtn}
                                onPress={handleApplyOtaUpdate}
                                activeOpacity={0.8}
                            >
                                <Ionicons name="refresh" size={16} color="#ffffff" />
                                <Text style={styles.reloadBtnText}>Muat Ulang</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                )}
            </SmoothModal>

            <GlobalAlert
                visible={alertConfig.visible}
                title={alertConfig.title}
                message={alertConfig.message}
                type={alertConfig.type}
                onClose={() => setAlertConfig((prev) => ({ ...prev, visible: false }))}
            />
        </>
    );
}

const styles = StyleSheet.create({
    modalCard: {
        paddingHorizontal: 24,
        paddingTop: 26,
        paddingBottom: 22,
        maxWidth: 400,
    },
    centerContent: {
        alignItems: 'center',
        width: '100%',
    },
    progressIconWrap: {
        width: 76,
        height: 76,
        borderRadius: 38,
        backgroundColor: '#eff6ff',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    apkIconWrap: {
        width: 78,
        height: 78,
        borderRadius: 39,
        backgroundColor: '#eff6ff',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    readyIconWrap: {
        width: 78,
        height: 78,
        borderRadius: 39,
        backgroundColor: '#ecfdf5',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 19,
        fontWeight: 'bold',
        color: '#0f172a',
        textAlign: 'center',
        marginBottom: 8,
    },
    message: {
        fontSize: 14,
        color: '#64748b',
        textAlign: 'center',
        lineHeight: 21,
        marginBottom: 14,
    },
    boldText: {
        fontWeight: 'bold',
        color: '#0f172a',
    },
    changelogBox: {
        width: '100%',
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: '#e2e8f0',
        borderRadius: 12,
        padding: 12,
        marginBottom: 12,
    },
    changelogLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#334155',
        marginBottom: 4,
    },
    changelogText: {
        fontSize: 13,
        color: '#475569',
        lineHeight: 19,
    },
    metaBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: '#eff6ff',
        borderWidth: 1,
        borderColor: '#bfdbfe',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
        marginBottom: 18,
    },
    metaBadgeText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#1e3a8a',
    },
    progressBarWrap: {
        width: '100%',
        marginBottom: 18,
    },
    progressBarTrack: {
        width: '100%',
        height: 10,
        borderRadius: 5,
        backgroundColor: '#e2e8f0',
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        borderRadius: 5,
        backgroundColor: '#1e3a8a',
    },
    progressStatsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: 8,
    },
    progressStatText: {
        fontSize: 12,
        color: '#64748b',
        fontWeight: '600',
    },
    progressPercentText: {
        fontSize: 12,
        color: '#1e3a8a',
        fontWeight: '700',
    },
    buttonRow: {
        flexDirection: 'row',
        width: '100%',
        gap: 10,
        marginTop: 4,
    },
    laterBtn: {
        flex: 1,
        minHeight: 44,
        paddingVertical: 12,
        borderRadius: 14,
        backgroundColor: '#f1f5f9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    laterBtnText: {
        color: '#475569',
        fontWeight: '600',
        fontSize: 14,
    },
    reloadBtn: {
        flex: 1.5,
        flexDirection: 'row',
        gap: 6,
        paddingVertical: 13,
        borderRadius: 14,
        backgroundColor: '#1e3a8a',
        alignItems: 'center',
        justifyContent: 'center',
    },
    reloadBtnText: {
        color: '#ffffff',
        fontWeight: '700',
        fontSize: 14,
    },
});
