import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';
import { compareSemver } from './apkUpdater';

const manualCheckListeners = new Set();

export function getAppVersionLabel() {
    const jsVersion = process.env.EXPO_PUBLIC_APP_VERSION;
    const nativeVersion = Application.nativeApplicationVersion;

    if (jsVersion && nativeVersion) {
        return compareSemver(nativeVersion, jsVersion) > 0 ? nativeVersion : jsVersion;
    }

    return jsVersion || nativeVersion || Constants.expoConfig?.version || '1.0.0';
}

export function getOtaRuntimeInfo() {
    return {
        isEnabled: Boolean(Updates.isEnabled),
        isEmbeddedLaunch: Boolean(Updates.isEmbeddedLaunch),
        updateId: Updates.updateId || null,
        channel: Updates.channel || null,
        runtimeVersion: Updates.runtimeVersion || null,
        createdAt: Updates.createdAt || null,
    };
}

export function canUseOtaUpdates() {
    return Platform.OS !== 'web' && !__DEV__ && Boolean(Updates.isEnabled);
}

export async function checkForOtaUpdateAsync() {
    if (Platform.OS === 'web') {
        return { status: 'unsupported', reason: 'web' };
    }
    if (__DEV__ || !Updates.isEnabled) {
        return { status: 'unsupported', reason: __DEV__ ? 'dev' : 'disabled' };
    }

    try {
        const result = await Updates.checkForUpdateAsync();
        if (!result?.isAvailable) {
            return { status: 'up-to-date' };
        }

        return {
            status: 'available',
            manifest: result.manifest || null,
        };
    } catch (error) {
        const msg = String(error?.message || '').toLowerCase();
        if (
            msg.includes('no channel named') ||
            msg.includes('channel not found') ||
            error?.status === 404 ||
            error?.response?.status === 404
        ) {
            return { status: 'no-channel' };
        }
        throw error;
    }
}

export async function fetchOtaUpdateAsync() {
    const result = await Updates.fetchUpdateAsync();
    return {
        isNew: Boolean(result?.isNew),
        manifest: result?.manifest || null,
    };
}

export async function reloadWithOtaUpdateAsync() {
    await Updates.reloadAsync();
}

export function registerOtaCheckListener(listener) {
    manualCheckListeners.add(listener);
    return () => {
        manualCheckListeners.delete(listener);
    };
}

export function triggerOtaUpdateCheck() {
    if (manualCheckListeners.size === 0) {
        return false;
    }
    manualCheckListeners.forEach((listener) => {
        try {
            listener();
        } catch {
            // Ignore listener errors
        }
    });
    return true;
}
