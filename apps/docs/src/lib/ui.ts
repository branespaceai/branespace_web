import { createSignal } from 'solid-js';

/** Shared open state for the header-triggered dialogs, so any page chrome can open them. */
export const [navOpen, setNavOpen] = createSignal(false);
export const [searchOpen, setSearchOpen] = createSignal(false);

export const isApplePlatform = typeof navigator !== 'undefined'
  && /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
