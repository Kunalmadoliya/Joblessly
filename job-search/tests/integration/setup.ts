// Point the app's env at the test database before any app module loads.
if (process.env.TEST_DATABASE_URL) {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.BETTER_AUTH_SECRET ??= "integration-test-secret-integration-test-secret";
}

export const hasTestDb = Boolean(process.env.TEST_DATABASE_URL);
