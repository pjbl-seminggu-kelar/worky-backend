import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { errorHandler } from '../src/middlewares/error.middleware';
import { AppError } from '../src/utils/errors';
import { logEventsSchema } from '../src/schemas/session.schema';

function createMockRes() {
  let statusCode = 0;
  let body: any = null;

  const res: any = {
    status(code: number) {
      statusCode = code;
      return {
        json(data: any) {
          body = data;
        },
      };
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
  };
}

describe('errorHandler middleware', () => {
  it('should return 400 with validation issue details on ZodError', () => {
    let caughtError: unknown;
    try {
      logEventsSchema.parse({});
    } catch (err) {
      caughtError = err;
    }

    const { res, getStatus, getBody } = createMockRes();
    errorHandler(caughtError as Error, {} as any, res, () => {});

    assert.equal(getStatus(), 400);
    const body = getBody();
    assert.equal(body.status, 'error');
    assert.equal(body.message, 'Validation failed');
    assert.ok(Array.isArray(body.errors));
    assert.equal(body.errors.length, 1);
    assert.equal(body.errors[0].path, 'events');
    assert.equal(typeof body.errors[0].message, 'string');
    assert.ok(body.errors[0].message.length > 0);
  });

  it('should return AppError statusCode and message', () => {
    const { res, getStatus, getBody } = createMockRes();
    errorHandler(new AppError(404, 'Not found'), {} as any, res, () => {});

    assert.equal(getStatus(), 404);
    assert.deepEqual(getBody(), {
      status: 'error',
      message: 'Not found',
    });
  });

  it('should return 500 Internal Server Error for unhandled errors', () => {
    const originalConsoleError = console.error;
    console.error = () => {};

    try {
      const { res, getStatus, getBody } = createMockRes();
      errorHandler(new Error('boom'), {} as any, res, () => {});

      assert.equal(getStatus(), 500);
      assert.deepEqual(getBody(), {
        status: 'error',
        message: 'Internal Server Error',
      });
    } finally {
      console.error = originalConsoleError;
    }
  });
});
