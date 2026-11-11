import "server-only";
import { unstable_cache } from "next/cache";
import { getSiteContentContext, readSitePopup, saveSitePopup } from './siteContentServer';
import { DEFAULT_POPUP_CONFIG, validatePopupConfig } from "./popupConfig";

export const POPUP_CACHE_TAG = "editable-popup-config";
export async function readPopupConfig(backend) {
    if (backend === undefined) backend = (await getSiteContentContext()).backend;
    const config = await readSitePopup(backend);
    return config ? validatePopupConfig(config) : { ...DEFAULT_POPUP_CONFIG };
}
export const writePopupConfig = saveSitePopup;
// This project does not enable Cache Components; use the persistent Data Cache.
const cachedPopup = unstable_cache((backend, _revision) => readPopupConfig(backend), ['editable-popup-config-v2'], { tags: [POPUP_CACHE_TAG], revalidate: false });
export async function getCachedPopupConfig() {
    const { backend, revision } = await getSiteContentContext();
    return cachedPopup(backend, revision);
}
