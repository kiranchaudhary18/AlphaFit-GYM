import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import app from '../src/app.js';

process.env.NODE_ENV = 'test';
process.env.GYM_INQUIRY_EMAIL = '';

let server;
let baseUrl;

before(async () => {
  server = createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test('contact enquiry validates submissions and reports missing email configuration', async () => {
  const invalidResponse = await fetch(`${baseUrl}/api/contact/enquiries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name: 'A', email: 'invalid' }),
  });
  assert.equal(invalidResponse.status, 400);

  const validResponse = await fetch(`${baseUrl}/api/contact/enquiries`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      name: 'Gym Visitor',
      email: 'visitor@example.com',
      phone: '+91 98765 43210',
      subject: 'Membership question',
      message: 'Please share the available membership options.',
    }),
  });
  assert.equal(validResponse.status, 503);
  const responseBody = await validResponse.json();
  assert.match(responseBody.message, /GYM_INQUIRY_EMAIL/);
});

test('API root and health endpoints report that the service is running', async () => {
  const rootResponse = await fetch(baseUrl);
  assert.equal(rootResponse.status, 200);
  assert.deepEqual(await rootResponse.json(), {
    status: 'ok',
    message: 'AlphaFit Gym API is running',
    health: '/api/health',
  });

  const healthResponse = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthResponse.status, 200);
  assert.deepEqual(await healthResponse.json(), {
    status: 'ok',
    message: 'AlphaFit Gym API is healthy',
  });
});
