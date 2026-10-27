import 'server-only';
import { getDashboardDatabasePool } from './database.mjs';
import { createRevisionMonitor, readReportRevision } from './revision.mjs';

const key = '__GAMEHOUSE_DASHBOARD_REVISION_MONITOR__';
export function getRevisionMonitor() {
  return globalThis[key] ||= createRevisionMonitor(() => readReportRevision(getDashboardDatabasePool()));
}
