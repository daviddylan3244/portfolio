import { useSyncExternalStore } from 'react';

// How much room the dashboard has: 0 for a phone or a panel beside a chat, 1 for a window
// over half of the screen, 2 for one over all of it.
const WIDTHS = [700, 1200].map((width) => window.matchMedia(`(min-width: ${width}px)`));
const onChange = (tell) => {
    WIDTHS.forEach((one) => one.addEventListener('change', tell));
    return () => WIDTHS.forEach((one) => one.removeEventListener('change', tell));
};
const read = () => WIDTHS.filter((one) => one.matches).length;

export const useSize = () => useSyncExternalStore(onChange, read);
