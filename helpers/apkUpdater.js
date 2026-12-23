import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { Platform } from 'react-native';
import api, { BASE_URL, FILES_URL } from './api';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 268435456;

const getAllowedApkHosts = () => {
    const hosts = new Set();
    for (const raw of [BASE_URL, FILES_URL]) {
        try {
            if (raw) hosts.add(new URL(raw).hostname.toLowerCase());
        } catch {
            // Ignore malformed URL config
        }
    }
    return hosts;
};

export function isTrustedApkUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return false;
    try {
        const parsed = new URL(rawUrl.trim());
        const protocol = parsed.protocol.toLowerCase();
        if (protocol !== 'https:' && !(__DEV__ && protocol === 'http:')) {
            return false;
        }
        const host = parsed.hostname.toLowerCase();
        if (host === 'serrata.xyz' || host.endsWith('.serrata.xyz')) {
            return true;
        }
        return getAllowedApkHosts().has(host);
    } catch {
        return false;
    }
}

export function getInstalledAppMeta() {
    const versionName =
        Application.nativeApplicationVersion ||
        process.env.EXPO_PUBLIC_APP_VERSION ||
        Constants.expoConfig?.version ||
        '1.0.0';

    const versionCode = parseInt(Application.nativeBuildVersion || '0', 10) || 0;

    return {
        versionName,
        versionCode,
    };
}

export function compareSemver(a, b) {
    const parse = (val) => {
        const clean = String(val || '0.0.0').trim().replace(/^v/i, '').split('+')[0];
        const dashIdx = clean.indexOf('-');
        const coreStr = dashIdx >= 0 ? clean.slice(0, dashIdx) : clean;
        const pre = dashIdx >= 0 ? clean.slice(dashIdx + 1) : '';
        const core = coreStr.split('.').map((n) => parseInt(n, 10) || 0);
        return { core, pre };
    };

    const pa = parse(a);
    const pb = parse(b);
    const len = Math.max(pa.core.length, pb.core.length, 3);

    for (let i = 0; i < len; i += 1) {
        const na = pa.core[i] || 0;
        const nb = pb.core[i] || 0;
        if (na > nb) return 1;
        if (na < nb) return -1;
    }

    if (!pa.pre && !pb.pre) return 0;
    if (!pa.pre) return 1;
    if (!pb.pre) return -1;

    const preA = pa.pre.split('.');
    const preB = pb.pre.split('.');
    const preLen = Math.max(preA.length, preB.length);
    for (let i = 0; i < preLen; i += 1) {
        if (preA[i] === undefined) return -1;
        if (preB[i] === undefined) return 1;
        const numA = /^\d+$/.test(preA[i]) ? Number(preA[i]) : null;
        const numB = /^\d+$/.test(preB[i]) ? Number(preB[i]) : null;
        if (numA !== null && numB !== null) {
            if (numA > numB) return 1;
            if (numA < numB) return -1;
        } else if (preA[i] !== preB[i]) {
            return preA[i] > preB[i] ? 1 : -1;
        }
    }
    return 0;
}

export function isNewerApkRelease(release, installed) {
    if (!release?.apk_url || !release?.version) {
        return false;
    }

    const remoteCode = Number(release.version_code || 0);
    const localCode = Number(installed.versionCode || 0);

    if (remoteCode > 0 && localCode > 0) {
        if (remoteCode > localCode) return true;
        if (remoteCode < localCode) return false;
        return compareSemver(release.version, installed.versionName) > 0;
    }

    return compareSemver(release.version, installed.versionName) > 0;
}

export async function checkForApkUpdateAsync() {
    if (Platform.OS !== 'android') {
        return { available: false, unsupported: true };
    }

    const installed = getInstalledAppMeta();
    const response = await api.get('/app-version', { timeout: 8000 });
    const release = response?.data;

    if (!release || !release.apk_url || !release.version) {
        return { available: false, release: null, installed };
    }

    if (!isTrustedApkUrl(release.apk_url)) {
        return { available: false, release: null, installed, untrustedUrl: true };
    }

    const available = isNewerApkRelease(release, installed);
    const belowMinVersion =
        Boolean(release.min_version) &&
        compareSemver(installed.versionName, release.min_version) < 0;
    const forceUpdate = Boolean(release.force_update) || belowMinVersion;

    return {
        available,
        release,
        forceUpdate,
        installed,
    };
}

export async function createApkDownloadTask(apkUrl, onProgress) {
    if (!isTrustedApkUrl(apkUrl)) {
        throw new Error('URL pembaruan APK tidak valid atau tidak tepercaya.');
    }
    if (!FileSystem.cacheDirectory) {
        throw new Error('Direktori cache perangkat tidak tersedia.');
    }

    const targetUri = `${FileSystem.cacheDirectory}SerrataKost-update.apk`;
    await FileSystem.deleteAsync(targetUri, { idempotent: true });

    const downloadResumable = FileSystem.createDownloadResumable(
        apkUrl,
        targetUri,
        {},
        (progressData) => {
            if (!onProgress) return;
            const written = progressData.totalBytesWritten || 0;
            const total = progressData.totalBytesExpectedToWrite || 0;
            const ratio = total > 0 ? Math.min(1, Math.max(0, written / total)) : 0;
            onProgress({
                progress: ratio,
                writtenBytes: written,
                totalBytes: total,
            });
        }
    );

    return { downloadResumable, targetUri };
}

export async function installDownloadedApkAsync(localUri) {
    const info = await FileSystem.getInfoAsync(localUri);
    if (!info.exists) {
        throw new Error('File APK tidak ditemukan di penyimpanan sementara.');
    }

    const contentUri = await FileSystem.getContentUriAsync(localUri);

    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
        data: contentUri,
        flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
        type: 'application/vnd.android.package-archive',
    });
}

export function formatBytes(bytes) {
    const num = Number(bytes || 0);
    if (!num || num <= 0) return '0 MB';
    return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}
