import path from 'node:path';
import { pathToFileURL } from 'node:url';

// PM2's ESM container can keep ProcessContainerFork.js in argv[1]. Child node
// processes can also inherit pm_exec_path, so accept either exact entry path.
export function scriptIsMain(url, runtime = process) {
  return [runtime.argv[1], runtime.env.pm_exec_path].some(entry => entry && pathToFileURL(path.resolve(entry)).href === url);
}
