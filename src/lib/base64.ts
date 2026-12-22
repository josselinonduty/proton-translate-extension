export const toBase64 = (bytes: Uint8Array): string => {
    let binary = '';
    for (let start = 0; start < bytes.length; start += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(start, start + 0x8000));
    }
    return btoa(binary);
};

export const fromBase64 = (data: string) => Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
