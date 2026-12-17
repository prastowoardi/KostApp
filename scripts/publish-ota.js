#!/usr/bin/env node
/* global __dirname */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');
const buildVersionPath = path.join(projectRoot, '.build_version');

let appVersion = '1.0.0';
try {
    const appJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'app.json'), 'utf8'));
    if (appJson.expo?.version) appVersion = appJson.expo.version;
} catch {}

if (fs.existsSync(buildVersionPath)) {
    try {
        const stored = fs.readFileSync(buildVersionPath, 'utf8').trim();
        if (stored) appVersion = stored;
    } catch {}
}

const args = process.argv.slice(2);
const noBump = args.includes('--no-bump');
const bumpMinor = args.includes('--minor');
const bumpMajor = args.includes('--major');
const versionArg = args.find((arg) => arg.startsWith('--version=') || arg.startsWith('-v='));
const branchArg = args.find((arg) => arg.startsWith('--branch=') || arg.startsWith('-b='));
const messageArg = args.find((arg) => arg.startsWith('--message=') || arg.startsWith('-m='));
const positionalMsg = args.filter((arg) => !arg.startsWith('-')).join(' ');

let nextVersion = appVersion;
if (versionArg) {
    nextVersion = versionArg.split('=')[1].trim();
} else if (!noBump) {
    const parts = appVersion.split('.').map((n) => parseInt(n, 10) || 0);
    while (parts.length < 3) parts.push(0);
    if (bumpMajor) {
        parts[0] += 1;
        parts[1] = 0;
        parts[2] = 0;
    } else if (bumpMinor) {
        parts[1] += 1;
        parts[2] = 0;
    } else {
        parts[2] += 1;
    }
    nextVersion = parts.join('.');
}

if (nextVersion !== appVersion || !fs.existsSync(buildVersionPath)) {
    fs.writeFileSync(buildVersionPath, nextVersion + '\n', 'utf8');
    console.log(`\n🚀 Versi OTA dinaikkan: v${appVersion} ➜ v${nextVersion}`);
    appVersion = nextVersion;
}

const branch = branchArg ? branchArg.split('=')[1].trim() : 'production';
const rawMessage = messageArg ? messageArg.slice(messageArg.indexOf('=') + 1).trim() : positionalMsg;
const message = rawMessage || `Update OTA v${appVersion}`;

console.log('\n======================================================');
console.log('⚡ PUBLISH OTA UPDATE (EAS UPDATE) - SERRATA KOST');
console.log('======================================================');
console.log(`🌿 Branch / Channel : ${branch}`);
console.log(`🏷️  Versi JS Bundle  : v${appVersion}`);
console.log(`🌐 Production URL   : https://serrata.xyz/api`);
console.log(`📝 Catatan Rilis    : ${message}`);
console.log('------------------------------------------------------\n');

const env = {
    ...process.env,
    NODE_ENV: 'production',
    EXPO_PUBLIC_API_URL: 'https://serrata.xyz/api',
    EXPO_PUBLIC_APP_VERSION: appVersion,
};

const isWindows = process.platform === 'win32';
const npxCli = path.join(path.dirname(process.execPath), 'node_modules/npm/bin/npx-cli.js');
const runNpx = (npxArgs, opts) => {
    if (isWindows && fs.existsSync(npxCli)) {
        return spawnSync(process.execPath, [npxCli, ...npxArgs], opts);
    }
    return spawnSync(isWindows ? 'npx.cmd' : 'npx', npxArgs, { ...opts, shell: isWindows });
};

// Ensure the EAS update channel exists and points to the target branch
const channelCheck = runNpx(['eas-cli', 'channel:view', branch], {
    cwd: projectRoot,
    env,
    stdio: 'ignore',
});

if (channelCheck.status !== 0) {
    console.log(`🔗 Membuat channel EAS "${branch}" dan menghubungkannya ke branch "${branch}"...`);
    runNpx(['eas-cli', 'channel:create', branch, '--non-interactive'], {
        cwd: projectRoot,
        env,
        stdio: 'inherit',
    });
}

const result = runNpx(['eas-cli', 'update', '--branch', branch, '--message', message, '--clear-cache'], {
    cwd: projectRoot,
    env,
    stdio: 'inherit',
});

if (result.status !== 0) {
    if (result.error) console.error(result.error.message);
    console.error('\n❌ Publish OTA gagal! Pastikan sudah login (`npx eas-cli login`) dan runtimeVersion cocok.');
    process.exit(result.status || 1);
}

console.log(`\n✅ Update OTA v${appVersion} berhasil dipublikasikan ke branch "${branch}"!`);
