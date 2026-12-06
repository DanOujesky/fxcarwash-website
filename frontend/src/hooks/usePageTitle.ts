import { useEffect } from "react";

const BRAND = "F.X. CarWash";

/** Sets document.title as "<title> | F.X. CarWash" (or the given full title). */
export function usePageTitle(title?: string, full = false) {
  useEffect(() => {
    if (!title) return;
    document.title = full ? title : `${title} | ${BRAND}`;
  }, [title, full]);
}
