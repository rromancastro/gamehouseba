import "server-only";
import { unstable_cache } from "next/cache";
import { getAdminDb } from "./firebaseAdmin";
import { DEFAULT_POPUP_CONFIG, validatePopupConfig } from "./popupConfig";

export const POPUP_CACHE_TAG = "editable-popup-config";
export const getPopupDocument = () => getAdminDb().collection("site-settings").doc("editable-popup");
export async function readPopupConfig() {
    const snapshot = await getPopupDocument().get();
    return snapshot.exists ? validatePopupConfig(snapshot.data()) : { ...DEFAULT_POPUP_CONFIG };
}
// This project does not enable Cache Components; use the persistent Data Cache.
export const getCachedPopupConfig = unstable_cache(readPopupConfig, ["editable-popup-config-v1"], { tags: [POPUP_CACHE_TAG], revalidate: false });
