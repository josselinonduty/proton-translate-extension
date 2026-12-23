/** Where the field button can go, apart from the DOM so it can be tested. All in the window's coordinates. */
import type { Box } from './replacement';

export const BUTTON_SIZE = 28;
const GAP = 4;

const boxAt = (left: number, top: number): Box => ({ left, top, right: left + BUTTON_SIZE, bottom: top + BUTTON_SIZE });

export const intersect = (a: Box, b: Box): Box => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
});

export const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

export const contains = (outer: Box, inner: Box) =>
    inner.left >= outer.left && inner.top >= outer.top && inner.right <= outer.right && inner.bottom <= outer.bottom;

/** The bottom right corner of the field, clear of its scrollbar and of its resize grip. */
export const insideSpot = (field: Box, scrollbar: number, grip: number) =>
    boxAt(field.right - scrollbar - GAP - BUTTON_SIZE, field.bottom - Math.max(grip, GAP) - BUTTON_SIZE);

/** Under the field, beside it, over it: in order of preference. */
export const outsideSpots = ({ top, right, bottom }: Box) => [
    boxAt(right - BUTTON_SIZE, bottom + GAP),
    boxAt(right + GAP, bottom - BUTTON_SIZE),
    boxAt(right - BUTTON_SIZE, top - GAP - BUTTON_SIZE),
];
