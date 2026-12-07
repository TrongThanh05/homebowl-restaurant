// src/admin/components/ImageUploadField.jsx
// Reusable image field: supports direct URL/filename input or uploading JPG/PNG/WEBP via POST /uploads

import { useState } from 'react';
import adminApi from '../services/adminApi.js';
import { resolveImage } from '../utils/adminFormat.js';

export default function ImageUploadField({
  label = 'Hình ảnh',
  value = '',
  onChange,
  disabled = false,
  placeholder = '/uploads/images/... hoặc tên file',
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setUploadError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await adminApi.post('/uploads', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = res.data?.data?.url;
      if (url) onChange(url);
    } catch (err) {
      setUploadError(err.response?.data?.error?.message || err.message || 'Upload ảnh thất bại');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="adm-form-group">
      {label && <label className="adm-label">{label}</label>}
      <div className="d-flex align-items-center adm-gap-2">
        <input
          className="adm-input"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled || uploading}
          placeholder={placeholder}
        />
        <label
          className={`adm-btn adm-btn--outline adm-btn--sm mb-0 adm-nowrap${disabled || uploading ? ' disabled' : ''}`}
          style={{ cursor: disabled || uploading ? 'not-allowed' : 'pointer' }}
        >
          <i className={`fas ${uploading ? 'fa-spinner fa-spin' : 'fa-upload'}`} aria-hidden="true" />
          {uploading ? 'Đang tải...' : 'Tải ảnh'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            disabled={disabled || uploading}
            style={{ display: 'none' }}
          />
        </label>
      </div>
      {uploadError && <div className="adm-error-msg">{uploadError}</div>}
      {value && (
        <div className="mt-2">
          <img
            src={resolveImage(value)}
            alt="Preview"
            style={{ maxWidth: 120, maxHeight: 80, borderRadius: 6, objectFit: 'cover', border: '1px solid var(--adm-border)' }}
            onError={(e) => { e.target.style.display = 'none'; }}
          />
        </div>
      )}
    </div>
  );
}
