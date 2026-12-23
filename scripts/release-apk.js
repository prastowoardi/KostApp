#!/usr/bin/env node
/* global __dirname */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

const projectRoot = path.resolve(__dirname, '..');

// Load .env without overwriting variables already set in the shell
const envPath = path.join(projectRoot, '.env');
if (fs.existsSync(envPath)) {
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx === -1) continue;
        const key = line.slice(0, eqIdx).trim().replace(/^export\s+/, '');
        let value = line.slice(eqIdx + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (key && process.env[key] === undefined) {
            process.env[key] = value;
        }
    }
}

const buildsDir = path.join(projectRoot, 'builds');
const metaPath = path.join(buildsDir, '.latest_meta.json');
const buildVersionPath = path.join(projectRoot, '.build_version');

const args = process.argv.slice(2);
const getFlag = (prefix) => {
    const found = args.find((a) => a.startsWith(prefix));
    return found ? found.slice(prefix.length).trim() : null;
};

const apiUrl = (getFlag('--api-url=') || process.env.EXPO_PUBLIC_API_URL || 'https://serrata.xyz/api')
    .replace(/\/+$/, '')
    .replace(/\/api$/, '') + '/api';
const changelog = getFlag('--changelog=') || getFlag('-m=') || args.find((a) => !a.startsWith('-')) || '';
const minVersion = getFlag('--min-version=') || '';
const apkUrlOverride = getFlag('--url=') || '';
const forceUpdate = args.includes('--force');

let meta = {};
if (fs.existsSync(metaPath)) {
    try {
        meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    } catch {}
}

let version = getFlag('--version=') || meta.version;
if (!version && fs.existsSync(buildVersionPath)) {
    version = fs.readFileSync(buildVersionPath, 'utf8').trim();
}
if (!version) version = '1.0.0';

const EPOCH_START = 1704067200000;
const explicitVersion = getFlag('--version=');
const explicitVersionCode = getFlag('--version-code=');
const versionOverridden = Boolean(apkUrlOverride || (explicitVersion && explicitVersion !== meta.version));
const versionCode = Number(
    explicitVersionCode ||
    (!versionOverridden && meta.versionCode ? meta.versionCode : Math.floor((Date.now() - EPOCH_START) / 1000))
);
const apkPath = path.resolve(projectRoot, meta.apkPath || 'builds/SerrataKost-latest.apk');

if (!apkUrlOverride && !fs.existsSync(apkPath)) {
    console.error(`❌ File APK tidak ditemukan: ${apkPath}`);
    console.error('   Jalankan `npm run build:prod` terlebih dahulu atau sertakan `--url=<link-apk>`.');
    process.exit(1);
}

function ask(question, hidden = false) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
        });
        if (hidden && process.stdout.isTTY) {
            const origWrite = rl._writeToOutput;
            rl._writeToOutput = function (str) {
                if (str.includes(question)) origWrite.call(rl, question);
                else origWrite.call(rl, '*');
            };
        }
        rl.question(question, (answer) => {
            rl.close();
            if (hidden) process.stdout.write('\n');
            resolve(hidden ? answer : answer.trim());
        });
    });
}

async function resolveAdminToken() {
    if (process.env.ADMIN_TOKEN) return process.env.ADMIN_TOKEN.trim();

    const email = process.env.ADMIN_EMAIL || (await ask('Email Admin: '));
    const password = process.env.ADMIN_PASSWORD || (await ask('Password Admin: ', true));

    const loginRes = await fetch(`${apiUrl}/login`, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
    });

    const loginJson = await loginRes.json().catch(() => ({}));
    if (!loginRes.ok || !loginJson.token) {
        throw new Error(loginJson.message || `Login gagal (HTTP ${loginRes.status})`);
    }

    return loginJson.token;
}

async function main() {
    console.log('\n======================================================');
    console.log('🚀 PUBLISH APK RELEASE (IN-APP UPDATE) - SERRATA KOST');
    console.log('======================================================');
    console.log(`🌐 API Endpoint : ${apiUrl}/admin/app-release`);
    console.log(`🏷️  Versi APK    : v${version} (versionCode: ${versionCode})`);
    console.log(`🔒 Wajib Update : ${forceUpdate ? 'Ya' : 'Opsional'}`);
    if (changelog) console.log(`📝 Changelog    : ${changelog}`);
    console.log(apkUrlOverride ? `🔗 URL APK      : ${apkUrlOverride}` : `📦 File APK     : ${path.relative(projectRoot, apkPath)}`);
    console.log('------------------------------------------------------\n');

    const token = await resolveAdminToken();

    const formData = new FormData();
    formData.append('version', version);
    formData.append('version_code', String(versionCode));
    formData.append('force_update', forceUpdate ? '1' : '0');
    if (minVersion) formData.append('min_version', minVersion);
    if (changelog) formData.append('changelog', changelog);

    if (apkUrlOverride) {
        formData.append('apk_url', apkUrlOverride);
    } else {
        const apkBlob = await fs.openAsBlob(apkPath, { type: 'application/vnd.android.package-archive' });
        formData.append('apk_file', apkBlob, `SerrataKost-v${version}.apk`);
    }

    console.log('⬆️  Mengunggah rilis APK ke server...');

    const res = await fetch(`${apiUrl}/admin/app-release`, {
        method: 'POST',
        headers: {
            Accept: 'application/json',
            Authorization: `Bearer ${token}`,
        },
        body: formData,
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
        throw new Error(json.message || `Upload gagal (HTTP ${res.status})`);
    }

    console.log('\n✅ Rilis APK berhasil dipublikasikan!');
    if (json.data?.apk_url) {
        console.log(`🔗 Download URL : ${json.data.apk_url}`);
    }
    console.log('📱 Semua aplikasi pengguna sekarang otomatis mendapat popup update APK!\n');
}

main().catch((err) => {
    console.error(`\n❌ Gagal publish APK: ${err.message}`);
    process.exit(1);
});
