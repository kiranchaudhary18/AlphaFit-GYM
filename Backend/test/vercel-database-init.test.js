import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

const originalEnvironment = process.env.NODE_ENV;
const originalMongoUri = process.env.MONGODB_URI;
process.env.NODE_ENV = 'development';
delete process.env.MONGODB_URI;

const { default: app } = await import('../src/app.js');
let server;
let baseUrl;

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  if (originalEnvironment === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = originalEnvironment;
  if (originalMongoUri === undefined) delete process.env.MONGODB_URI;
  else process.env.MONGODB_URI = originalMongoUri;
});

test('database-backed API requests connect before querying and health stays available', async () => {
  const healthResponse = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthResponse.status, 200);

  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      identifier: 'member@example.test',
      password: 'not-a-real-password',
    }),
  });
  assert.equal(loginResponse.status, 500);
  assert.match((await loginResponse.json()).message, /MONGODB_URI is not set/);
});
