import configuration from '../../../playwright.production.config';

// Audit-only: use the production server already started by the main verification.
const auditConfiguration = {
  ...configuration,
  testDir: '../../../e2e-production',
  outputDir: '../../../test-results/production-audit',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/production-audit', open: 'never' }]],
  webServer: undefined,
};

export default auditConfiguration;
