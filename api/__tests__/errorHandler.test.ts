import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import { apiErrorHandler } from '../errorHandler';

test('internal API errors are logged with the full error object', async () => {
  const app = express();
  app.post('/api/license/activate', (_req, _res, next) => {
    next(new Error('test activation failure'));
  });
  app.use(apiErrorHandler);
  const server = app.listen(0, '127.0.0.1');
  const logged: unknown[][] = [];
  const originalError = console.error;

  try {
    await once(server, 'listening');
    const address = server.address();
    assert.ok(address && typeof address !== 'string');

    console.error = (...args) => {
      logged.push(args);
    };

    const response = await fetch(`http://127.0.0.1:${address.port}/api/license/activate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{',
    });

    assert.equal(response.status, 500);
    assert.equal(logged.length, 1);
    assert.match(String(logged[0][0]), /POST \/api\/license\/activate/);
    const loggedError = logged[0][1];
    assert.ok(loggedError instanceof Error);
    assert.ok(loggedError.stack);
  } finally {
    console.error = originalError;
    server.close();
    await once(server, 'close');
  }
});
