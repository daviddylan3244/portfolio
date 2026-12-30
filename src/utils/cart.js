import { useSyncExternalStore } from 'react';
import { countInCart } from './counter';

// What is in the cart: the ids of the things, each once, the last one added
// first. It is kept on this device only, and other open tabs hear of a change.
const KEY = 'store-cart';

const read = () => {
    try {
        const ids = JSON.parse(window.localStorage.getItem(KEY));
        return Array.isArray(ids) ? ids : [];
    } catch {
        return [];
    }
};

let ids = read();
const listeners = new Set();
const tell = () => listeners.forEach((listener) => listener());

const keep = (next) => {
    ids = next;
    try {
        window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
        // Private windows may keep nothing; the cart then lasts as long as the page.
    }
    tell();
};

export const addToCart = (id) => {
    if (ids.includes(id)) return;
    keep([id, ...ids]);
    countInCart(id);
};

export const removeFromCart = (id) => {
    if (ids.includes(id)) keep(ids.filter((other) => other !== id));
};

export const clearCart = () => {
    if (ids.length) keep([]);
};

const onOtherTab = (event) => {
    if (event.key !== KEY && event.key !== null) return;
    ids = read();
    tell();
};

const subscribe = (listener) => {
    if (!listeners.size) {
        // Nobody listened for a while, so another tab may have changed it.
        ids = read();
        window.addEventListener('storage', onOtherTab);
    }
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
        if (!listeners.size) window.removeEventListener('storage', onOtherTab);
    };
};

export const isInCart = (id) => ids.includes(id);

export const useCart = () => useSyncExternalStore(subscribe, () => ids);
