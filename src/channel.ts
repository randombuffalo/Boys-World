/** Build channel: '' for the live game, 'staging' for the /staging/ test build. */
export const CHANNEL: string = import.meta.env.VITE_CHANNEL ?? '';
/** Prefix for localStorage keys so staging saves never touch live saves. */
export const KEY = (k: string) => (CHANNEL ? `${CHANNEL}.` : '') + k;
