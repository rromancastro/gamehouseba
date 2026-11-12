const { parsedEnv = {} } = require('@next/env').loadEnvConfig(__dirname, false, { info() {}, error() {} });
const env = { ...parsedEnv, NODE_ENV: 'production', NEXT_BUILD_DIRECTORY: '.next', NEXT_LOW_MEMORY_BUILD: 'true' };
module.exports = { apps: [
  {
    name: 'game-house', cwd: __dirname, script: 'node_modules/next/dist/bin/next',
    args: 'start --hostname 127.0.0.1 --port 3004', interpreter: process.execPath,
    instances: 1, exec_mode: 'fork', autorestart: true, restart_delay: 3000, env,
  },
  {
    name: 'game-house-expenses', cwd: __dirname, script: 'scripts/process-expense-notifications.mjs',
    interpreter: process.execPath, instances: 1, exec_mode: 'fork', autorestart: true,
    restart_delay: 15000, kill_timeout: 180000, max_memory_restart: '250M', env,
  },
] };
