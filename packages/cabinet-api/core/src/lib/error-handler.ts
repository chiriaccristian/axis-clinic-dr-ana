import type { ErrorRequestHandler } from 'express';
import { describeError } from './describe-error';
import { HttpError } from './http-error';

export type ErrorLogger = (line: string) => void;

/** True for the error body-parser raises on a body that is not JSON. */
function isJsonSyntaxError(err: unknown): boolean {
  return (
    err instanceof SyntaxError &&
    'type' in err &&
    err.type === 'entity.parse.failed'
  );
}

/** True for the error body-parser raises on a body over the size limit. */
function isTooLarge(err: unknown): boolean {
  return (
    err instanceof Error && 'type' in err && err.type === 'entity.too.large'
  );
}

/**
 * Turns errors into `{ error: { code, message } }` answers. Unexpected
 * errors are logged by their first line only and answered without detail.
 */
export function createErrorHandler(log: ErrorLogger): ErrorRequestHandler {
  // Express recognises error handlers by their four parameters.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  return (err: unknown, req, res, next) => {
    if (err instanceof HttpError) {
      res
        .status(err.status)
        .json({ error: { code: err.code, message: err.message } });
    } else if (isJsonSyntaxError(err)) {
      res
        .status(400)
        .json({ error: { code: 'invalid_json', message: 'Invalid JSON' } });
    } else if (isTooLarge(err)) {
      res.status(413).json({
        error: { code: 'payload_too_large', message: 'Request too large' },
      });
    } else {
      log(`[ error ] ${req.method} ${req.path}: ${describeError(err)}`);
      res.status(500).json({
        error: { code: 'internal_error', message: 'Something went wrong' },
      });
    }
  };
}
