import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests',timeout:45000,workers:1,retries:0,globalSetup:'./tests/global-setup.ts',use:{baseURL:'http://127.0.0.1:5173',channel:'msedge',headless:true,viewport:{width:1440,height:1000},screenshot:'only-on-failure'},reporter:[['list'],['json',{outputFile:'test-results/results.json'}]]});
