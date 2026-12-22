/** Shorter texts are set larger. The site's own thresholds. */
export const textSize = (length: number) =>
    length <= 90 ? 'text-xl' : length <= 240 ? 'text-l' : length <= 560 ? 'text-m' : 'text-s';
