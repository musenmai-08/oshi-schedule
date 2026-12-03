#!/usr/bin/env node
import { App } from 'aws-cdk-lib';
import { loadConfig } from '../lib/config.js';
import { ServerlessOshiScheduleStack } from '../lib/serverless-stack.js';

const app = new App();
const config = loadConfig(app);

new ServerlessOshiScheduleStack(app, 'oshi-schedule-production', {
  env: { account: config.account, region: config.region },
  config,
  description: `Oshi Schedule ${config.environmentName} application infrastructure`,
});
