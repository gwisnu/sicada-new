import serverless from 'serverless-http';
import { createApiApp } from '../../apiApp.ts';

const app = createApiApp();

// Mark image/png as binary so radar WMS tiles (/api/radar/wms) pass through Netlify Functions intact
export const handler = serverless(app, {
  binary: ['image/png', 'image/*'],
});
