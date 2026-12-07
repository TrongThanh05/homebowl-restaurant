// backend/src/controllers/customer.controller.js
// Endpoints cho khách hàng đang đăng nhập
// Mọi endpoint đều xác định user từ req.user (token), KHÔNG nhận id từ body/params

import * as customerService from '../services/customer.service.js';
import { sendSuccess, sendError } from '../utils/http.js';
import { readJsonBody } from '../utils/http.js';
import { env }          from '../config/env.js';
import { badRequest }   from '../utils/errors.js';

export async function getProfileController(req, res) {
  try {
    const data = await customerService.getProfile(req.user.id);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function updateProfileController(req, res) {
  try {
    const body = await readJsonBody(req, env.MAX_BODY_BYTES);
    const data = await customerService.updateProfile(req.user.id, body);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

/**
 * Upload avatar: parse multipart/form-data bằng busboy.
 * Busboy được chọn vì backend dùng Node thuần (không có Express/multer).
 * Nó nhẹ (zero native deps), hoạt động với IncomingMessage, không làm thay đổi
 * các route khác, và tránh phải tự viết parser boundary theo spec RFC 2046.
 */
export async function uploadAvatarController(req, res) {
  try {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      throw badRequest('Yêu cầu phải là multipart/form-data');
    }

    // Dynamic import để không ảnh hưởng các route không dùng
    const { default: Busboy } = await import('busboy');

    const fileInfo = await new Promise((resolve, reject) => {
      const bb = Busboy({
        headers: req.headers,
        limits: { fileSize: 2 * 1024 * 1024 + 1, files: 1 },
      });

      let found = false;

      bb.on('file', (fieldname, stream, info) => {
        if (fieldname !== 'avatar') { stream.resume(); return; }
        found = true;

        const chunks = [];
        let size = 0;

        stream.on('data', (chunk) => {
          size += chunk.length;
          chunks.push(chunk);
        });

        stream.on('limit', () => {
          reject(badRequest('Ảnh vượt quá giới hạn 2 MB'));
        });

        stream.on('end', () => {
          resolve({ buffer: Buffer.concat(chunks), mimeType: info.mimeType, size });
        });

        stream.on('error', reject);
      });

      bb.on('finish', () => {
        if (!found) reject(badRequest('Thiếu trường avatar'));
      });

      bb.on('error', reject);
      req.pipe(bb);
    });

    const data = await customerService.saveAvatar(req.user.id, fileInfo);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function listReservationsController(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data  = await customerService.listReservations(req.user.id, query);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function getReservationDetailController(req, res) {
  try {
    const data = await customerService.getReservationDetail(req.user.id, req.params.id);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function listCustomersController(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data = await customerService.listCustomers(query);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}
