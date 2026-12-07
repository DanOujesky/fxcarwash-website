const STORAGE_KEY = "eshop_preview_granted";
const ESHOP_ENABLED = import.meta.env.VITE_ESHOP_ENABLED === "true";
const PREVIEW_CODE = import.meta.env.VITE_ESHOP_PREVIEW_CODE as string | undefined;

function readGrant(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeGrant(code: string) {
  try {
    sessionStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* storage blocked — the URL param still works for this view */
  }
}

// Runs once on initial page load — seed the grant from ?preview=… so it
// survives in-app navigation within this tab.
if (PREVIEW_CODE) {
  const params = new URLSearchParams(window.location.search);
  if (params.get("preview") === PREVIEW_CODE) writeGrant(PREVIEW_CODE);
}

/** Whether the F.X. card e-shop (login, cards, cart…) is open for this visitor. */
export function isEshopAvailable(search: string = window.location.search): boolean {
  if (ESHOP_ENABLED) return true;
  if (!PREVIEW_CODE) return false;
  const params = new URLSearchParams(search);
  if (params.get("preview") === PREVIEW_CODE) {
    writeGrant(PREVIEW_CODE);
    return true;
  }
  return readGrant() === PREVIEW_CODE;
}
