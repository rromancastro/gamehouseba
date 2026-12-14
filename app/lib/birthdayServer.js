import 'server-only';
import {unstable_cache} from 'next/cache';
import {getAdminDb} from './firebaseAdmin';
import {getDashboardDatabasePool} from './dashboard/database.mjs';
import {getSiteContentContext} from './siteContentServer';
import {getSiteContentBackend} from './siteContentModel.mjs';
import {birthdayDefaults} from './birthdayModel.mjs';
import {BIRTHDAY_SETTINGS_ID, birthdayState, readSqlBirthdays, listSqlBirthdayHistory, saveSqlBirthdays, saveFirestoreBirthdays} from './birthdayRepository.mjs';

export const BIRTHDAY_TAG = 'birthday-page';
export async function readBirthdays(backend = getSiteContentBackend()) {
  if (backend === 'mysql') return readSqlBirthdays(getDashboardDatabasePool());
  const snapshot = await getAdminDb().collection('site-settings').doc(BIRTHDAY_SETTINGS_ID).get();
  return birthdayState(snapshot.exists ? snapshot.data() : null);
}
export async function birthdayHistory() {
  if (getSiteContentBackend() === 'mysql') return listSqlBirthdayHistory(getDashboardDatabasePool());
  const snapshot = await getAdminDb().collection('site-settings').orderBy('__name__').startAt('birthday-history-').endAt('birthday-history-\uf8ff').get();
  return snapshot.docs.map(doc => doc.data()).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50);
}
export const saveBirthdays = (config, version, actor) => getSiteContentBackend() === 'mysql'
  ? saveSqlBirthdays(getDashboardDatabasePool(), config, version, actor)
  : saveFirestoreBirthdays(getAdminDb(), config, version, actor);
const cachedBirthdays = unstable_cache((backend, _revision) => readBirthdays(backend), ['birthday-page-v5'], {tags: [BIRTHDAY_TAG], revalidate: 3600});
export async function birthdaysForRender() {
  let timer;
  const unavailable = () => ({...birthdayDefaults(), prices: null});
  try {
    return await Promise.race([
      (async () => { const {backend, revision} = await getSiteContentContext(); return (await cachedBirthdays(backend, revision)).config; })(),
      new Promise(resolve => { timer = setTimeout(() => resolve(unavailable()), 2500); }),
    ]);
  } catch { return unavailable(); }
  finally { clearTimeout(timer); }
}
