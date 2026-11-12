module.exports = { apps: [{
  name: 'game-house-expenses', script: 'scripts/process-expense-notifications.mjs', cwd: __dirname,
  instances: 1, exec_mode: 'fork', autorestart: true, restart_delay: 15000,
  kill_timeout: 180000, max_memory_restart: '250M', env: { NODE_ENV: 'production' },
}] };
