import type { Handoff } from './protocol';

/** The site's own largest limit, for PDFs on paid plans. */
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/heic': '.heic',
    'application/pdf': '.pdf',
};

export const fileNameFor = (url: string, mime: string): string => {
    const path = url.startsWith('data:') ? '' : new URL(url).pathname;
    let name = path.split('/').pop() ?? '';
    try {
        name = decodeURIComponent(name);
    } catch {
        // Kept encoded.
    }
    const extension = EXTENSIONS[mime];
    if (/\.[a-z0-9]{2,4}$/i.test(name)) {
        return name;
    }
    return `${name || 'file'}${extension ?? ''}`;
};

export const toBase64 = (bytes: Uint8Array): string => {
    let binary = '';
    for (let start = 0; start < bytes.length; start += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
    }
    return btoa(binary);
};

export const fetchFile = async (kind: 'image' | 'document', url: string): Promise<Handoff> => {
    const response = await fetch(url, { credentials: 'include' });
    if (!response.ok) {
        throw new Error(`The file could not be downloaded (${response.status})`);
    }
    const blob = await response.blob();
    if (blob.size > MAX_FILE_BYTES) {
        throw new Error('This file is larger than Proton Translate accepts');
    }
    const mime = blob.type.split(';')[0]!;
    const data = toBase64(new Uint8Array(await blob.arrayBuffer()));
    return { kind, name: fileNameFor(url, mime), mime, data };
};
