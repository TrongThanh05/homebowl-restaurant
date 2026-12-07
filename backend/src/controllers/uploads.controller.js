// src/controllers/uploads.controller.js
// Shared secure image upload endpoint (jpg/png/webp, magic bytes check, crypto filename, path traversal guard)

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { sendSuccess, sendError } from '../utils/http.js';
import { badRequest } from '../utils/errors.js';
import { detectImageType } from '../utils/imageMagic.js';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
const UPLOAD_IMAGES_DIR = path.resolve('uploads', 'images');

export async function uploadImage(req, res) {
  try {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) {
      throw badRequest('Yêu cầu phải là multipart/form-data');
    }

    const { default: Busboy } = await import('busboy');

    const buffer = await new Promise((resolve, reject) => {
      const bb = Busboy({
        headers: req.headers,
        limits: { fileSize: MAX_UPLOAD_BYTES + 1, files: 1 },
      });

      let found = false;
      let limitHit = false;

      bb.on('file', (fieldname, stream) => {
        if (fieldname !== 'file' && fieldname !== 'image') {
          stream.resume();
          return;
        }
        found = true;
        const chunks = [];

        stream.on('data', (chunk) => {
          chunks.push(chunk);
        });

        stream.on('limit', () => {
          limitHit = true;
          stream.resume();
          reject(badRequest('Ảnh vượt quá giới hạn 5 MB'));
        });

        stream.on('end', () => {
          if (!limitHit) resolve(Buffer.concat(chunks));
        });

        stream.on('error', reject);
      });

      bb.on('finish', () => {
        if (!found && !limitHit) reject(badRequest('Thiếu file ảnh (field "file" hoặc "image")'));
      });

      bb.on('error', reject);
      req.pipe(bb);
    });

    if (buffer.length > MAX_UPLOAD_BYTES) {
      throw badRequest('Ảnh vượt quá giới hạn 5 MB');
    }

    const detected = detectImageType(buffer);
    if (!detected) {
      throw badRequest('Chỉ chấp nhận ảnh định dạng JPG, PNG hoặc WEBP hợp lệ');
    }

    const filename = `${crypto.randomBytes(16).toString('hex')}${detected.ext}`;
    fs.mkdirSync(UPLOAD_IMAGES_DIR, { recursive: true });
    const targetPath = path.resolve(UPLOAD_IMAGES_DIR, filename);

    if (!targetPath.startsWith(UPLOAD_IMAGES_DIR + path.sep)) {
      throw badRequest('Đường dẫn file không hợp lệ');
    }

    fs.writeFileSync(targetPath, buffer);

    sendSuccess(res, {
      url: `/uploads/images/${filename}`,
      mime_type: detected.mime,
      size: buffer.length,
    }, 201);
  } catch (err) {
    sendError(res, err);
  }
}
