/**
 * Utility functions for formatting currencies, dates, text, and asset URLs.
 */
import { BASE_URL, FILES_URL, IS_PROD, STORAGE_URL } from './api.js';

/**
 * Format a number to Indonesian Rupiah currency string.
 * Example: 1500000 -> "Rp 1.500.000"
 */
export const formatRupiah = (value) => {
    if (value === null || value === undefined || isNaN(Number(value))) {
        return 'Rp 0';
    }
    const num = Math.round(Number(value));
    return `Rp ${num.toLocaleString('id-ID')}`;
};

/**
 * Parse YYYY-MM-DD, YYYY-MM, or space-separated SQL timestamps safely across Hermes/JSC and timezones.
 */
const parseSafeDate = (dateString) => {
    if (!dateString) return null;
    if (dateString instanceof Date) return isNaN(dateString.getTime()) ? null : dateString;
    const str = String(dateString).trim();
    if (!str) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        const [y, m, d] = str.split('-').map(Number);
        return new Date(y, m - 1, d);
    }
    if (/^\d{4}-\d{2}$/.test(str)) {
        const [y, m] = str.split('-').map(Number);
        return new Date(y, m - 1, 1);
    }
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(str)) {
        const normalized = str.replace(' ', 'T');
        const d = new Date(normalized);
        if (!isNaN(d.getTime())) return d;
    }
    const d = new Date(str);
    return isNaN(d.getTime()) ? null : d;
};

/**
 * Format raw date string into standard Indonesian date format.
 * Example: "2026-10-30" -> "30 Okt 2026"
 */
export const formatDate = (dateString, withTime = false) => {
    if (!dateString) return '-';
    try {
        const date = parseSafeDate(dateString);
        if (!date) return '-';
        
        const options = {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
        };
        return date.toLocaleDateString('id-ID', options);
    } catch {
        return '-';
    }
};

/**
 * Format date string into Month Year format.
 * Example: "2026-10-01" -> "Oktober 2026"
 */
export const formatMonthYear = (dateString) => {
    if (!dateString) return '-';
    try {
        const date = parseSafeDate(dateString);
        if (!date) return '-';
        return date.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
    } catch {
        return '-';
    }
};

/**
 * Extract 1-2 letters initial from a user or tenant name.
 */
export const getInitials = (name) => {
    if (!name || typeof name !== 'string') return '?';
    const words = name.trim().split(/\s+/);
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
};

/**
 * Get the proper entity ID for API calls (prioritize UUID over integer ID).
 */
export const getEntityId = (entity) => {
    if (!entity) return '';
    return entity.uuid || entity.id || '';
};

/**
 * Resolve full storage URL for uploaded files/receipts.
 * Correctly handles:
 * - Production Cloudflare R2 / S3 URLs (mapping serrata.xyz/storage to files.serrata.xyz)
 * - Already absolute files.serrata.xyz URLs
 * - Relative paths with/without 'storage/' prefix
 * - Localhost/127.0.0.1 normalization to active BASE_URL
 */
export const getStorageUrl = (path) => {
    if (!path) return null;
    if (typeof path === 'object') {
        if (path.uri) return getStorageUrl(path.uri);
        if (path.url) return getStorageUrl(path.url);
        return null;
    }
    const cleanPath = String(path).trim();
    if (!cleanPath || cleanPath === '[object Object]' || cleanPath === 'undefined' || cleanPath === 'null') {
        return null;
    }

    // Pass local device URIs and data URIs through untouched
    if (/^(file|content|data|blob):/i.test(cleanPath)) {
        return cleanPath;
    }

    // If pointing to serrata.xyz/storage/ (in prod, files are hosted on files.serrata.xyz without /storage)
    if (/^https?:\/\/([^/]+\.)?serrata\.xyz\/storage\//i.test(cleanPath)) {
        const idx = cleanPath.indexOf('/storage/');
        const relative = cleanPath.slice(idx + '/storage/'.length).replace(/^\/+/, '');
        return `${FILES_URL}/${relative}`;
    }

    // Already full URL on files.serrata.xyz
    if (/^https?:\/\/files\.serrata\.xyz(\/|$)/i.test(cleanPath)) {
        return cleanPath;
    }

    // If it contains /storage/ on our API host or localhost/dev server
    if (/^https?:\/\//i.test(cleanPath)) {
        let parsedHost = '';
        let baseHost = '';
        try {
            parsedHost = new URL(cleanPath).hostname.toLowerCase();
            baseHost = new URL(BASE_URL).hostname.toLowerCase();
        } catch {
            return cleanPath;
        }

        const isLocalHost = parsedHost === 'localhost' || parsedHost === '127.0.0.1';
        const isAppHost = parsedHost === baseHost;
        const storageIdx = cleanPath.indexOf('/storage/');

        if ((isLocalHost || isAppHost) && storageIdx >= 0) {
            const relative = cleanPath.slice(storageIdx + '/storage/'.length).replace(/^\/+/, '');
            return IS_PROD ? `${FILES_URL}/${relative}` : `${STORAGE_URL}/${relative}`;
        }

        if (isLocalHost) {
            if (IS_PROD) {
                const stripped = cleanPath.replace(/^https?:\/\/[^/]+\/?(storage\/)?/, '');
                return `${FILES_URL}/${stripped}`;
            }
            return cleanPath.replace(/^https?:\/\/[^/]+/, BASE_URL);
        }

        return cleanPath;
    }

    // Relative path (e.g. "receipts/xxx.jpg" or "storage/proofs/xxx.jpg")
    const stripped = cleanPath.replace(/^\/?storage\//, '').replace(/^\/+/, '');
    if (IS_PROD) {
        return `${FILES_URL}/${stripped}`;
    }
    return `${STORAGE_URL}/${stripped}`;
};

/**
 * Fallback storage URL in case primary storage URL (e.g. R2) fails or returns 404.
 * Swaps between files.serrata.xyz and {BASE_URL}/storage.
 */
export const getFallbackStorageUrl = (path) => {
    if (!path) return null;
    if (typeof path === 'object') {
        if (path.uri) return getFallbackStorageUrl(path.uri);
        if (path.url) return getFallbackStorageUrl(path.url);
        return null;
    }
    const cleanPath = String(path).trim();
    if (!cleanPath || cleanPath === '[object Object]' || cleanPath === 'undefined' || cleanPath === 'null') {
        return null;
    }
    if (/^(file|content|data|blob):/i.test(cleanPath)) {
        return null;
    }

    const stripped = cleanPath
        .replace(/^https?:\/\/[^/]+\/?(storage\/)?/, '')
        .replace(/^\/?storage\//, '')
        .replace(/^\/+/, '');

    if (!stripped) return null;

    // If in prod (primary is FILES_URL), fallback to BASE_URL/storage
    if (IS_PROD) {
        return `${BASE_URL}/storage/${stripped}`;
    }
    // If in dev, fallback to FILES_URL
    return `${FILES_URL}/${stripped}`;
};

/**
 * Format 'YYYY-MM' period string to Indonesian Month and Year.
 * Safe from UTC timezone shift.
 * Example: "2026-10" -> "Oktober 2026"
 */
export const formatPeriodIndo = (periodStr) => {
    if (!periodStr) return '-';
    const parts = String(periodStr).split('-');
    if (parts.length >= 2) {
        const year = parseInt(parts[0], 10);
        const monthIndex = parseInt(parts[1], 10) - 1;
        const months = [
            'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
            'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
        ];
        if (monthIndex >= 0 && monthIndex < 12 && !isNaN(year)) {
            return `${months[monthIndex]} ${year}`;
        }
    }
    return String(periodStr);
};

/**
 * Add or subtract months from a 'YYYY-MM' string.
 * Example: addMonthsToPeriod("2026-10", 1) -> "2026-11"
 * Example: addMonthsToPeriod("2026-12", 1) -> "2027-01"
 */
export const addMonthsToPeriod = (periodStr, n = 1) => {
    if (!periodStr) return '';
    const parts = String(periodStr).split('-');
    if (parts.length < 2) return periodStr;
    let year = parseInt(parts[0], 10);
    let month = parseInt(parts[1], 10);
    if (isNaN(year) || isNaN(month)) return periodStr;
    month += n;
    while (month > 12) {
        month -= 12;
        year += 1;
    }
    while (month < 1) {
        month += 12;
        year -= 1;
    }
    return `${year}-${String(month).padStart(2, '0')}`;
};

/**
 * Return current local date as 'YYYY-MM-DD' without UTC offset drift.
 */
export const getLocalDateString = (d = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

/**
 * Normalize API date strings (ISO UTC, space-separated datetime, or YYYY-MM-DD)
 * into a local 'YYYY-MM-DD' string without UTC day shift.
 */
export const toLocalIsoDate = (dateStr) => {
    if (!dateStr) return '';
    const str = String(dateStr).trim();
    if (!str) return '';
    if (str.includes('T') || str.endsWith('Z')) {
        const parsed = new Date(str);
        if (!isNaN(parsed.getTime())) {
            return getLocalDateString(parsed);
        }
    }
    const dateOnly = str.split(' ')[0];
    return /^\d{4}-\d{2}-\d{2}$/.test(dateOnly) ? dateOnly : dateStr;
};

/**
 * Parse a 'YYYY-MM-DD' string into a local Date without UTC midnight shift.
 */
export const parseLocalDate = (dateStr) => {
    if (!dateStr) return new Date();
    const clean = toLocalIsoDate(dateStr);
    const parts = String(clean).split('-');
    if (parts.length === 3) {
        const y = parseInt(parts[0], 10);
        const m = parseInt(parts[1], 10);
        const d = parseInt(parts[2], 10);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
            return new Date(y, m - 1, d);
        }
    }
    const parsed = new Date(dateStr);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
};

/**
 * Derive normalized upload filename & MIME type and validate against allowed extensions & max size (default 5MB).
 */
export const resolveImageUpload = (
    assetOrUri,
    { prefix = 'upload', allowedExts = ['jpg', 'jpeg', 'png'], maxBytes = 5 * 1024 * 1024 } = {}
) => {
    const uri = typeof assetOrUri === 'string' ? assetOrUri : assetOrUri?.uri;
    const rawName = typeof assetOrUri === 'object' ? assetOrUri?.fileName : null;
    const rawMime = typeof assetOrUri === 'object' ? assetOrUri?.mimeType?.toLowerCase() : null;
    const fileSize = typeof assetOrUri === 'object' ? Number(assetOrUri?.fileSize || 0) : 0;

    if (!uri) {
        return { error: 'File gambar tidak valid.' };
    }
    if (fileSize > maxBytes) {
        const maxMb = Math.round(maxBytes / (1024 * 1024));
        return { error: `Ukuran file melebihi batas maksimal ${maxMb}MB.` };
    }

    const sourceForExt = String(rawName || uri).split(/[?#]/)[0];
    const extMatch = /\.([a-zA-Z0-9]+)$/.exec(sourceForExt);
    let ext = extMatch ? extMatch[1].toLowerCase() : '';

    if (!ext && rawMime) {
        const mimeMap = {
            'image/jpeg': 'jpg',
            'image/jpg': 'jpg',
            'image/png': 'png',
            'image/webp': 'webp',
            'image/heic': 'heic',
            'image/heif': 'heif',
            'image/gif': 'gif',
            'application/pdf': 'pdf',
        };
        ext = mimeMap[rawMime] || '';
    }

    if (!ext && uri.startsWith('data:')) {
        const dataMime = /^data:([^;,]+)/i.exec(uri)?.[1]?.toLowerCase();
        if (dataMime === 'image/png') ext = 'png';
        else if (dataMime === 'image/webp') ext = 'webp';
        else if (dataMime === 'image/jpeg' || dataMime === 'image/jpg') ext = 'jpg';
        else if (dataMime === 'application/pdf') ext = 'pdf';
    }

    if (!ext) ext = 'jpg';

    if (!allowedExts.includes(ext)) {
        const labels = allowedExts
            .filter((e) => e !== 'jpeg')
            .map((e) => e.toUpperCase())
            .join(', ');
        return { error: `Format file .${ext.toUpperCase()} belum didukung. Gunakan format ${labels}.` };
    }

    const normalizedExt = ext === 'jpeg' ? 'jpg' : ext;
    const mimeType =
        normalizedExt === 'pdf'
            ? 'application/pdf'
            : normalizedExt === 'jpg'
            ? 'image/jpeg'
            : `image/${normalizedExt}`;

    return {
        uri,
        name: `${prefix}_${Date.now()}.${normalizedExt}`,
        type: mimeType,
    };
};

/**
 * Return current local time as 'HH:mm'.
 */
export const getLocalTimeString = (d = new Date()) => {
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    return `${hours}:${minutes}`;
};

/**
 * Return current local period as 'YYYY-MM'.
 */
export const getLocalPeriodString = (d = new Date()) => {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
};

/**
 * Format payment date & time for receipt, modals, and WhatsApp.
 * Handles both plain objects, ISO UTC timestamps, and YYYY-MM-DD strings.
 * Example result: "31 Oktober 2026 jam 23:15 WIB"
 */
export const formatPaymentDateTime = (receiptOrDate, fallbackTime = null) => {
    if (!receiptOrDate) return '-';

    // If receipt object passed
    if (typeof receiptOrDate === 'object') {
        if (receiptOrDate.formatted_payment_date) {
            return receiptOrDate.formatted_payment_date;
        }
        if (receiptOrDate.payment_datetime) {
            return receiptOrDate.payment_datetime;
        }
        return formatPaymentDateTime(
            receiptOrDate.payment_date || receiptOrDate.created_at,
            receiptOrDate.payment_time
        );
    }

    const str = String(receiptOrDate).trim();
    if (!str) return '-';

    const months = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
    ];

    // If ISO UTC string (contains 'T' or 'Z'), format explicitly in WIB (Asia/Jakarta)
    if (str.includes('T') || str.endsWith('Z')) {
        const d = new Date(str);
        if (!isNaN(d.getTime())) {
            try {
                const partsMap = Object.fromEntries(
                    new Intl.DateTimeFormat('en-GB', {
                        timeZone: 'Asia/Jakarta',
                        day: 'numeric',
                        month: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                    })
                        .formatToParts(d)
                        .map((p) => [p.type, p.value])
                );
                const day = parseInt(partsMap.day, 10);
                const monthName = months[parseInt(partsMap.month, 10) - 1];
                const year = partsMap.year;
                const timePart = fallbackTime || `${partsMap.hour}:${partsMap.minute}`;
                return `${day} ${monthName} ${year} jam ${timePart} WIB`;
            } catch {
                const day = d.getDate();
                const monthName = months[d.getMonth()];
                const year = d.getFullYear();
                const hours = String(d.getHours()).padStart(2, '0');
                const minutes = String(d.getMinutes()).padStart(2, '0');
                const timePart = fallbackTime || `${hours}:${minutes}`;
                return `${day} ${monthName} ${year} jam ${timePart}`;
            }
        }
    }

    // If YYYY-MM-DD or YYYY-MM-DD HH:mm:ss
    const parts = str.split(' ')[0].split('-');
    if (parts.length === 3) {
        const year = parseInt(parts[0], 10);
        const monthIndex = parseInt(parts[1], 10) - 1;
        const day = parseInt(parts[2], 10);
        if (monthIndex >= 0 && monthIndex < 12 && !isNaN(day) && !isNaN(year)) {
            const rawTime = fallbackTime || (str.split(' ')[1] ? str.split(' ')[1].slice(0, 5) : null);
            if (!rawTime) {
                return `${day} ${months[monthIndex]} ${year}`;
            }
            return `${day} ${months[monthIndex]} ${year} jam ${rawTime} WIB`;
        }
    }

    return str;
};


