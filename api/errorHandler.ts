import type { NextFunction, Request, Response } from 'express';

export function apiErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  console.error(
    `Unhandled API error for ${req.method} ${req.originalUrl}:`,
    err
  );
  res.status(500).json({
    error: 'Hitilafu ya server imetokea. Jaribu tena baadaye.',
    code: 'internal_error',
  });
}
