import { defineConfig } from '@playwright/test';
export default defineConfig({testDir:'browser-tests',timeout:180_000,workers:1, use:{baseURL:'http://127.0.0.1:4173',viewport:{width:390,height:844},acceptDownloads:true},webServer:{command:'npm run preview -- --port 4173',url:'http://127.0.0.1:4173',reuseExistingServer:false,timeout:30000}});
