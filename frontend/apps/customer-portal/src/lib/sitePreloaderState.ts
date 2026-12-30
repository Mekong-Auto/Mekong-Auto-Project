let hasSiteRevealedOnce = false;
const revealedListeners = new Set<() => void>();

/** Trả về true ngay khi màn loading mở màn lần đầu (để các tải ngầm phụ không tranh CPU/GPU lúc loading). */
export function isSitePreloaderRevealed(): boolean {
  return hasSiteRevealedOnce;
}

export function subscribeSitePreloaderRevealed(fn: () => void): () => void {
  if (hasSiteRevealedOnce) {
    fn();
    return () => {};
  }
  revealedListeners.add(fn);
  return () => {
    revealedListeners.delete(fn);
  };
}

export function notifySitePreloaderRevealed() {
  if (hasSiteRevealedOnce) return;
  hasSiteRevealedOnce = true;
  revealedListeners.forEach((fn) => fn());
  revealedListeners.clear();
}
