import { HugomemoApi } from './api.js';
import { loadConfig } from './config.js';
import { publicError } from './errors.js';

async function main(): Promise<void> {
  try {
    const config = loadConfig();
    const health = await new HugomemoApi(config).health();
    console.log('HUGOMEMO QA DOCTOR');
    console.log(`api health       : ${health.ok ? 'PASS' : 'FAIL'}`);
    console.log(`database         : ${health.db_reachable ? 'PASS' : 'FAIL'}`);
    console.log(`access token     : ${config.apiAccessToken ? 'configured' : 'missing (read-only health only)'}`);
    console.log(`live state       : ${config.stateFile || config.bridgeUrl ? 'configured' : 'not configured'}`);
    console.log(`fixture controls : ${config.controlUrl && config.controlToken && config.allowMutations ? 'enabled (non-production only)' : 'disabled'}`);
    if (!health.ok || !health.db_reachable) process.exitCode = 1;
  } catch (error) {
    console.error(`HUGOMEMO QA DOCTOR: FAIL ${publicError(error).code}`);
    process.exitCode = 1;
  }
}

void main();
