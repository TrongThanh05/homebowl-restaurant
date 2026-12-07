// src/utils/errors.js
// Custom HTTP error classes and factory functions

export class HttpError extends Error {
  constructor(statusCode, message, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.name = 'HttpError';
  }
}

export function badRequest(message, code = 'BAD_REQUEST') {
  return new HttpError(400, message, code);
}

export function unauthorized(message = 'Chưa đăng nhập', code = 'UNAUTHORIZED') {
  return new HttpError(401, message, code);
}

export function forbidden(message = 'Không đủ quyền', code = 'FORBIDDEN') {
  return new HttpError(403, message, code);
}

export function notFound(message = 'Không tìm thấy') {
  return new HttpError(404, message, 'NOT_FOUND');
}

export function conflict(message, code = 'CONFLICT') {
  return new HttpError(409, message, code);
}

export function tooManyRequests(message = 'Quá nhiều yêu cầu, vui lòng thử lại sau') {
  return new HttpError(429, message, 'TOO_MANY_REQUESTS');
}

export function internal(message = 'Lỗi hệ thống') {
  return new HttpError(500, message, 'INTERNAL_ERROR');
}
