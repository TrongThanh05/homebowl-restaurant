// src/admin/pages/CmsPage.jsx
// Nội dung website: Blog, Sự kiện, Thư viện ảnh, Cài đặt chung, Newsletter

import { useState, useEffect, useCallback } from 'react';
import adminApi from '../services/adminApi.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import BilingualTabs from '../components/BilingualTabs.jsx';
import ImageUploadField from '../components/ImageUploadField.jsx';
import Pagination from '../components/Pagination.jsx';
import { resolveImage } from '../utils/adminFormat.js';

// ── helpers ───────────────────────────────────────────────────────────────────
function fmtDT(s) {
  if (!s) return '—';
  return new Date(s).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

// ── Blog Modal ────────────────────────────────────────────────────────────────
function BlogModal({ post, onSave, onClose }) {
  const [viForm, setVI] = useState({
    title: post?.title || '', content: post?.content || '',
    excerpt: post?.excerpt || '', image_url: post?.image_url || '',
    is_published: post?.is_published ?? false,
  });
  const [enForm, setEN] = useState({
    title: post?.en_title || '', content: post?.en_content || '',
  });
  const [err, setErr]       = useState('');
  const [saving, setSaving] = useState(false);
  const [langTab, setLangTab] = useState('vi');

  async function handleSave() {
    if (!viForm.title.trim()) { setErr('Tiêu đề (VI) là bắt buộc'); return; }
    setSaving(true); setErr('');
    try {
      const payload = {
        title: viForm.title.trim(),
        content: viForm.content.trim() || null,
        excerpt: viForm.excerpt.trim() || null,
        image_url: viForm.image_url.trim() || null,
        is_published: viForm.is_published,
      };
      let savedId = post?.id;
      if (post) {
        await adminApi.patch(`/blog-posts/${post.id}`, payload);
      } else {
        const res = await adminApi.post('/blog-posts', payload);
        savedId = res.data?.data?.id;
      }
      // Save EN translation if provided
      let translationWarning = '';
      if (savedId && (enForm.title.trim() || enForm.content.trim())) {
        try {
          await adminApi.patch(`/blog-posts/${savedId}/translations/en`, {
            title: enForm.title.trim() || viForm.title.trim(),
            content: enForm.content.trim() || null,
          });
        } catch (trErr) {
          const msg = trErr.response?.data?.error?.message || trErr.message;
          translationWarning = `Đã lưu bài viết tiếng Việt, nhưng lưu bản dịch tiếng Anh thất bại: ${msg}`;
        }
      }
      onSave(translationWarning);
    } catch (e) { setErr(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  const viContent = (
    <div>
      <div className="adm-form-group">
        <label className="adm-label">Tiêu đề *</label>
        <input className="adm-input" value={viForm.title}
          onChange={(e) => setVI({ ...viForm, title: e.target.value })}
          disabled={saving} placeholder="Tiêu đề bài viết..." />
      </div>
      <div className="adm-form-group">
        <label className="adm-label">Tóm tắt</label>
        <textarea className="adm-input" rows={2} value={viForm.excerpt}
          onChange={(e) => setVI({ ...viForm, excerpt: e.target.value })}
          disabled={saving} placeholder="Mô tả ngắn..." style={{ resize: 'vertical' }} />
      </div>
      <div className="adm-form-group">
        <label className="adm-label">Nội dung</label>
        <textarea className="adm-input" rows={5} value={viForm.content}
          onChange={(e) => setVI({ ...viForm, content: e.target.value })}
          disabled={saving} style={{ resize: 'vertical' }} />
      </div>
      <ImageUploadField
        label="Ảnh bìa bài viết"
        value={viForm.image_url}
        onChange={(url) => setVI({ ...viForm, image_url: url })}
        disabled={saving}
        placeholder="https://... hoặc tải ảnh"
      />
      <label className="adm-toggle-label">
        <div
          className={`adm-toggle${viForm.is_published ? ' adm-toggle--on' : ''}`}
          onClick={() => !saving && setVI({ ...viForm, is_published: !viForm.is_published })}
          role="switch" aria-checked={viForm.is_published} tabIndex={0}
          onKeyDown={(e) => e.key === ' ' && !saving && setVI({ ...viForm, is_published: !viForm.is_published })}
        >
          <div className="adm-toggle__thumb" />
        </div>
        <span>Đã đăng (công khai)</span>
      </label>
    </div>
  );

  const enContent = (
    <div>
      <div className="adm-form-group">
        <label className="adm-label">Title (EN)</label>
        <input className="adm-input" value={enForm.title}
          onChange={(e) => setEN({ ...enForm, title: e.target.value })}
          disabled={saving} placeholder="Post title in English..." />
      </div>
      <div className="adm-form-group">
        <label className="adm-label">Content (EN)</label>
        <textarea className="adm-input" rows={5} value={enForm.content}
          onChange={(e) => setEN({ ...enForm, content: e.target.value })}
          disabled={saving} style={{ resize: 'vertical' }} />
      </div>
    </div>
  );

  return (
    <div className="adm-modal-backdrop">
      <div className="adm-modal" style={{ maxWidth: 620 }}>
        <div className="adm-modal__header">
          <span className="adm-modal__title">
            <i className={`fas ${post ? 'fa-edit' : 'fa-plus'}`} style={{ marginRight: 8, color: 'var(--adm-accent)' }} />
            {post ? 'Sửa bài viết' : 'Thêm bài viết'}
          </span>
          <button className="adm-modal__close" onClick={onClose}>×</button>
        </div>
        <div className="adm-modal__body">
          {err && <AlertBox type="error">{err}</AlertBox>}
          <BilingualTabs
            activeTab={langTab}
            onChange={setLangTab}
            viContent={viContent}
            enContent={enContent}
          />
        </div>
        <div className="adm-modal__footer">
          <button className="adm-btn adm-btn--outline" onClick={onClose} disabled={saving}>Hủy</button>
          <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" style={{ marginRight: 6 }} />Đang lưu...</> : 'Lưu bài viết'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Event Modal ───────────────────────────────────────────────────────────────
function EventModal({ event, onSave, onClose }) {
  const [form, setForm]     = useState({
    title: event?.title || '', description: event?.description || '',
    event_date: event?.event_date ? event.event_date.slice(0, 16) : '',
    location: event?.location || '', image_url: event?.image_url || '',
    is_published: event?.is_published ?? false,
  });
  const [err, setErr]       = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.title.trim()) { setErr('Tiêu đề là bắt buộc'); return; }
    setSaving(true); setErr('');
    try {
      const payload = {
        title: form.title.trim(), description: form.description.trim() || null,
        event_date: form.event_date || null, location: form.location.trim() || null,
        image_url: form.image_url.trim() || null, is_published: form.is_published,
      };
      if (event) await adminApi.patch(`/events/${event.id}`, payload);
      else await adminApi.post('/events', payload);
      onSave();
    } catch (e) { setErr(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="adm-modal-backdrop">
      <div className="adm-modal" style={{ maxWidth: 520 }}>
        <div className="adm-modal__header">
          <span className="adm-modal__title">
            <i className={`fas ${event ? 'fa-edit' : 'fa-plus'}`} style={{ marginRight: 8, color: 'var(--adm-accent)' }} />
            {event ? 'Sửa sự kiện' : 'Thêm sự kiện'}
          </span>
          <button className="adm-modal__close" onClick={onClose}>×</button>
        </div>
        <div className="adm-modal__body">
          {err && <AlertBox type="error">{err}</AlertBox>}
          <div className="adm-form-group">
            <label className="adm-label">Tiêu đề *</label>
            <input className="adm-input" value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              disabled={saving} />
          </div>
          <div className="adm-row">
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Ngày / giờ</label>
                <input type="datetime-local" className="adm-input" value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                  disabled={saving} />
              </div>
            </div>
            <div className="adm-col">
              <div className="adm-form-group">
                <label className="adm-label">Địa điểm</label>
                <input className="adm-input" value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  disabled={saving} placeholder="Nhà hàng HomeBowl..." />
              </div>
            </div>
          </div>
          <div className="adm-form-group">
            <label className="adm-label">Mô tả</label>
            <textarea className="adm-input" rows={3} value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              disabled={saving} style={{ resize: 'vertical' }} />
          </div>
          <ImageUploadField
            label="Ảnh sự kiện"
            value={form.image_url}
            onChange={(url) => setForm({ ...form, image_url: url })}
            disabled={saving}
            placeholder="https://... hoặc tải ảnh"
          />
          <label className="adm-toggle-label">
            <div
              className={`adm-toggle${form.is_published ? ' adm-toggle--on' : ''}`}
              onClick={() => !saving && setForm({ ...form, is_published: !form.is_published })}
              role="switch" aria-checked={form.is_published} tabIndex={0}
              onKeyDown={(e) => e.key === ' ' && setForm({ ...form, is_published: !form.is_published })}
            >
              <div className="adm-toggle__thumb" />
            </div>
            <span>Hiển thị công khai</span>
          </label>
        </div>
        <div className="adm-modal__footer">
          <button className="adm-btn adm-btn--outline" onClick={onClose} disabled={saving}>Hủy</button>
          <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" style={{ marginRight: 6 }} />Đang lưu...</> : 'Lưu'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Settings Tab ──────────────────────────────────────────────────────────────
function SettingsTab() {
  const [settings, setSettings] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [edits, setEdits]       = useState({});
  const [saving, setSaving]     = useState(false);
  const [msg, setMsg]           = useState('');

  useEffect(() => {
    let active = true;
    async function fetchSettings() {
      try {
        const res = await adminApi.get('/settings');
        if (!active) return;
        const arr = Array.isArray(res.data?.data) ? res.data.data
          : Object.entries(res.data?.data || {}).map(([key, value]) => ({ key, value }));
        setSettings(arr);
        setLoading(false);
      } catch (e) {
        if (active) { setError(e.response?.data?.error?.message || e.message); setLoading(false); }
      }
    }
    fetchSettings();
    return () => { active = false; };
  }, []);

  async function handleSave() {
    setSaving(true); setError(''); setMsg('');
    try {
      await Promise.all(
        Object.entries(edits).map(([key, value]) =>
          adminApi.patch(`/settings/${key}`, { value })
        )
      );
      setMsg('Đã lưu cài đặt!');
      setEdits({});
      // refresh
      const res = await adminApi.get('/settings');
      const arr = Array.isArray(res.data?.data) ? res.data.data
        : Object.entries(res.data?.data || {}).map(([key, value]) => ({ key, value }));
      setSettings(arr);
    } catch (e) { setError(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  if (loading) return <LoadingSpinner />;

  return (
    <div className="adm-card">
      <div className="adm-card__header">
        <span className="adm-card__title"><i className="fas fa-cog" style={{ marginRight: 8 }} />Cài đặt chung</span>
        {Object.keys(edits).length > 0 && (
          <button className="adm-btn adm-btn--primary adm-btn--sm" onClick={handleSave} disabled={saving}>
            {saving ? '...' : 'Lưu thay đổi'}
          </button>
        )}
      </div>
      <div className="adm-card__body">
        {error && <AlertBox type="error">{error}</AlertBox>}
        {msg && <AlertBox type="success">{msg}</AlertBox>}
        {settings.length === 0 ? (
          <EmptyState icon="fa-cog" text="Không có cài đặt nào" />
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {settings.map((s) => (
              <div key={s.key} style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                <label className="adm-label" style={{ minWidth: 200, margin: 0, color: 'var(--adm-text-muted)', fontSize: 13 }}>
                  {s.key}
                </label>
                <input
                  className="adm-input"
                  style={{ flex: 1, minWidth: 200 }}
                  value={edits[s.key] !== undefined ? edits[s.key] : (s.value ?? '')}
                  onChange={(e) => setEdits({ ...edits, [s.key]: e.target.value })}
                  disabled={saving}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Gallery Modal ─────────────────────────────────────────────────────────────
function GalleryModal({ image, categories, onSave, onClose }) {
  const [form, setForm] = useState({
    title: image?.title || '',
    image_url: image?.image_url || '',
    thumb_url: image?.thumb_url || '',
    sort_order: String(image?.sort_order ?? 0),
    is_visible: image?.is_visible ?? true,
    en_title: '',
    category_ids: Array.isArray(image?.category_ids) ? image.category_ids : [],
  });
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    if (!form.image_url.trim()) { setErr('URL ảnh là bắt buộc'); return; }
    setSaving(true); setErr('');
    try {
      const payload = {
        title: form.title.trim() || null,
        image_url: form.image_url.trim(),
        thumb_url: (form.thumb_url || form.image_url).trim(),
        sort_order: Number(form.sort_order) || 0,
        is_visible: form.is_visible,
      };
      let savedId = image?.id;
      if (image) {
        await adminApi.patch(`/gallery/${image.id}`, payload);
      } else {
        const res = await adminApi.post('/gallery', payload);
        savedId = res.data?.data?.id;
      }
      if (savedId) {
        await adminApi.put(`/gallery/${savedId}/categories`, { category_ids: form.category_ids });
        if (form.en_title.trim()) {
          await adminApi.patch(`/gallery/${savedId}/translations/en`, { title: form.en_title.trim() });
        }
      }
      onSave();
    } catch (e) { setErr(e.response?.data?.error?.message || e.message); }
    finally { setSaving(false); }
  }

  return (
    <div className="adm-modal-backdrop">
      <div className="adm-modal" style={{ maxWidth: 520 }}>
        <div className="adm-modal__header">
          <span className="adm-modal__title">{image ? 'Sửa ảnh thư viện' : 'Thêm ảnh thư viện'}</span>
          <button className="adm-modal__close" onClick={onClose}>×</button>
        </div>
        <div className="adm-modal__body">
          {err && <AlertBox type="error">{err}</AlertBox>}
          <div className="adm-form-group">
            <label className="adm-label">Tiêu đề (VI)</label>
            <input className="adm-input" value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })} disabled={saving} />
          </div>
          <div className="adm-form-group">
            <label className="adm-label">Tiêu đề (EN)</label>
            <input className="adm-input" value={form.en_title}
              onChange={(e) => setForm({ ...form, en_title: e.target.value })} disabled={saving} />
          </div>
          <ImageUploadField
            label="Ảnh thư viện *"
            value={form.image_url}
            onChange={(url) => setForm({ ...form, image_url: url, thumb_url: form.thumb_url || url })}
            disabled={saving}
          />
          <div className="adm-form-group">
            <label className="adm-label">Danh mục ảnh</label>
            <div className="d-flex flex-wrap adm-gap-2">
              {(categories || []).map((c) => (
                <label key={c.id} className="d-flex align-items-center adm-gap-1" style={{ fontSize: 13 }}>
                  <input
                    type="checkbox"
                    checked={form.category_ids.includes(c.id)}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...form.category_ids, c.id]
                        : form.category_ids.filter((x) => x !== c.id);
                      setForm({ ...form, category_ids: next });
                    }}
                    disabled={saving}
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="adm-modal__footer">
          <button className="adm-btn adm-btn--outline" onClick={onClose} disabled={saving}>Hủy</button>
          <button className="adm-btn adm-btn--primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Đang lưu...' : 'Lưu ảnh'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CmsPage() {
  const [tab, setTab]           = useState('blog');
  const [posts, setPosts]       = useState([]);
  const [blogCats, setBlogCats] = useState([]);
  const [comments, setComments] = useState([]);
  const [events, setEvents]     = useState([]);
  const [gallery, setGallery]   = useState([]);
  const [galleryCats, setGalleryCats] = useState([]);
  const [reviews, setReviews]   = useState([]);
  const [newsletter, setNewsletter] = useState({ items: [], meta: { total: 0 } });
  const [newsPage, setNewsPage] = useState(1);
  const [newsSearch, setNewsSearch] = useState('');
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [warn, setWarn]         = useState('');
  const [search, setSearch]     = useState('');
  const [modal, setModal]       = useState(null); // 'blog' | 'event' | 'gallery'
  const [editing, setEditing]   = useState(null);
  const [confirm, setConfirm]   = useState(null);
  const [acting, setActing]     = useState(false);

  // Quick category create forms
  const [newBlogCat, setNewBlogCat] = useState({ name: '', en_name: '' });
  const [newGalCat, setNewGalCat] = useState({ name: '', slug: '', en_name: '' });
  const [reviewEnMap, setReviewEnMap] = useState({});

  const load = useCallback(() => {
    let active = true;
    async function fetchAll() {
      if (active) setLoading(true);
      if (active) setError('');
      const results = await Promise.allSettled([
        adminApi.get('/blog-posts'),
        adminApi.get('/events/all'),
        adminApi.get('/gallery/all'),
        adminApi.get('/newsletter-subscribers', {
          params: { page: newsPage, pageSize: 15, ...(newsSearch.trim() ? { search: newsSearch.trim() } : {}) },
        }),
        adminApi.get('/blog-categories'),
        adminApi.get('/blog-comments', { params: { status: 'all', pageSize: 50 } }),
        adminApi.get('/gallery-categories'),
        adminApi.get('/reviews/all', { params: { pageSize: 50 } }),
      ]);
      if (!active) return;
      const [blogRes, eventRes, galleryRes, newsRes, bCatRes, cmtRes, gCatRes, revRes] = results;
      setPosts(blogRes.status  === 'fulfilled' ? (Array.isArray(blogRes.value.data?.data)    ? blogRes.value.data.data    : []) : []);
      setEvents(eventRes.status === 'fulfilled' ? (Array.isArray(eventRes.value.data?.data)   ? eventRes.value.data.data   : []) : []);
      setGallery(galleryRes.status === 'fulfilled' ? (Array.isArray(galleryRes.value.data?.data) ? galleryRes.value.data.data : []) : []);
      if (newsRes.status === 'fulfilled') {
        const nd = newsRes.value.data?.data;
        setNewsletter(Array.isArray(nd) ? { items: nd, meta: { total: nd.length } } : (nd || { items: [], meta: { total: 0 } }));
      } else {
        setNewsletter({ items: [], meta: { total: 0 } });
      }
      setBlogCats(bCatRes.status === 'fulfilled' ? (Array.isArray(bCatRes.value.data?.data) ? bCatRes.value.data.data : []) : []);
      setComments(cmtRes.status === 'fulfilled' ? (cmtRes.value.data?.data?.items || []) : []);
      setGalleryCats(gCatRes.status === 'fulfilled' ? (Array.isArray(gCatRes.value.data?.data) ? gCatRes.value.data.data : []) : []);
      setReviews(revRes.status === 'fulfilled' ? (revRes.value.data?.data?.items || []) : []);

      if (results.every((r) => r.status === 'rejected')) {
        setError(results[0].reason?.response?.data?.error?.message || results[0].reason?.message || 'Không tải được nội dung CMS');
      }
      if (active) setLoading(false);
    }
    fetchAll();
    return () => { active = false; };
  }, [newsPage, newsSearch]);

  useEffect(() => load(), [load]);

  function closeModal() { setModal(null); setEditing(null); }
  function afterSave(warningMsg = '') {
    setWarn(warningMsg || '');
    closeModal();
    load();
  }

  async function handleDeleteBlog() {
    if (!confirm) return;
    setActing(true);
    try {
      await adminApi.delete(`/blog-posts/${confirm.id}`);
      setConfirm(null); load();
    } catch (e) {
      setError(e.response?.data?.error?.message || e.message);
      setConfirm(null);
    } finally { setActing(false); }
  }

  async function handleCreateBlogCat(e) {
    e.preventDefault();
    if (!newBlogCat.name.trim()) return;
    try {
      const res = await adminApi.post('/blog-categories', { name: newBlogCat.name.trim() });
      const cid = res.data?.data?.id;
      if (cid && newBlogCat.en_name.trim()) {
        await adminApi.patch(`/blog-categories/${cid}/translations/en`, { name: newBlogCat.en_name.trim() });
      }
      setNewBlogCat({ name: '', en_name: '' });
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleDeleteBlogCat(id) {
    try {
      await adminApi.delete(`/blog-categories/${id}`);
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleModerateComment(id, isApproved) {
    try {
      await adminApi.patch(`/blog-comments/${id}/approve`, { is_approved: isApproved });
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleDeleteComment(id) {
    try {
      await adminApi.delete(`/blog-comments/${id}`);
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleCreateGalleryCat(e) {
    e.preventDefault();
    if (!newGalCat.name.trim() || !newGalCat.slug.trim()) return;
    try {
      const res = await adminApi.post('/gallery-categories', { name: newGalCat.name.trim(), slug: newGalCat.slug.trim() });
      const cid = res.data?.data?.id;
      if (cid && newGalCat.en_name.trim()) {
        await adminApi.patch(`/gallery-categories/${cid}/translations/en`, { name: newGalCat.en_name.trim() });
      }
      setNewGalCat({ name: '', slug: '', en_name: '' });
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleDeleteGalleryCat(id) {
    try {
      await adminApi.delete(`/gallery-categories/${id}`);
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleDeleteGalleryImage(id) {
    try {
      await adminApi.delete(`/gallery/${id}`);
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handlePublishReview(id, isPublished) {
    try {
      await adminApi.patch(`/reviews/${id}/publish`, { is_published: isPublished });
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleSaveReviewEn(id) {
    const content = (reviewEnMap[id] || '').trim();
    if (!content) return;
    try {
      await adminApi.patch(`/reviews/${id}/translations/en`, { content });
      setWarn('');
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleDeleteReview(id) {
    try {
      await adminApi.delete(`/reviews/${id}`);
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleUnsubscribe(email) {
    try {
      await adminApi.delete(`/newsletter-subscribers/${encodeURIComponent(email)}`);
      load();
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  async function handleExportNewsletterCsv() {
    try {
      const res = await adminApi.get('/newsletter-subscribers/export', {
        params: newsSearch.trim() ? { search: newsSearch.trim() } : undefined,
        responseType: 'blob',
      });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'newsletter-subscribers.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) { setError(err.response?.data?.error?.message || err.message); }
  }

  // Filter helpers
  const filteredPosts = posts.filter((p) =>
    !search || p.title?.toLowerCase().includes(search.toLowerCase())
  );
  const filteredEvents = events.filter((e) =>
    !search || e.title?.toLowerCase().includes(search.toLowerCase())
  );

  const TABS = [
    { key: 'blog',       label: 'Blog',         icon: 'fa-blog',           count: posts.length },
    { key: 'comments',   label: 'Bình luận',    icon: 'fa-comments',       count: comments.length },
    { key: 'events',     label: 'Sự kiện',      icon: 'fa-calendar-alt',   count: events.length },
    { key: 'gallery',    label: 'Thư viện ảnh', icon: 'fa-images',         count: gallery.length },
    { key: 'reviews',    label: 'Đánh giá',     icon: 'fa-star',           count: reviews.length },
    { key: 'settings',   label: 'Cài đặt',      icon: 'fa-cog',            count: null },
    { key: 'newsletter', label: 'Newsletter',   icon: 'fa-envelope',       count: newsletter.meta?.total ?? newsletter.items?.length ?? 0 },
  ];

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Nội dung website</h1>
          <p className="adm-page-subtitle">Quản lý blog, bình luận, sự kiện, thư viện ảnh, đánh giá và cài đặt chung</p>
        </div>
        <div className="adm-page-header__actions">
          {tab === 'blog' && (
            <button className="adm-btn adm-btn--primary" onClick={() => { setEditing(null); setModal('blog'); }}>
              <i className="fas fa-plus" /> Thêm bài viết
            </button>
          )}
          {tab === 'events' && (
            <button className="adm-btn adm-btn--primary" onClick={() => { setEditing(null); setModal('event'); }}>
              <i className="fas fa-plus" /> Thêm sự kiện
            </button>
          )}
          {tab === 'gallery' && (
            <button className="adm-btn adm-btn--primary" onClick={() => { setEditing(null); setModal('gallery'); }}>
              <i className="fas fa-plus" /> Thêm ảnh
            </button>
          )}
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}
      {warn && <AlertBox type="warning">{warn}</AlertBox>}

      {/* Tabs */}
      <div className="adm-filter-tabs adm-mb-4" style={{ flexWrap: 'wrap' }}>
        {TABS.map(({ key, label, icon, count }) => (
          <button key={key} className={`adm-filter-tab${tab === key ? ' active' : ''}`}
            onClick={() => { setTab(key); setSearch(''); }}>
            <i className={`fas ${icon}`} style={{ marginRight: 6 }} />
            {label}
            {count !== null && (
              <span className="adm-badge adm-badge--muted" style={{ marginLeft: 6 }}>{count}</span>
            )}
          </button>
        ))}
      </div>

      {/* ── BLOG TAB ── */}
      {tab === 'blog' && (
        <div>
          <div className="adm-card mb-4">
            <div className="adm-card__header">
              <span className="adm-card__title">Danh mục Blog ({blogCats.length})</span>
            </div>
            <div className="adm-card__body">
              <form onSubmit={handleCreateBlogCat} className="d-flex flex-wrap adm-gap-2 mb-3">
                <input className="adm-input" style={{ maxWidth: 200 }} placeholder="Tên danh mục (VI)"
                  value={newBlogCat.name} onChange={(e) => setNewBlogCat({ ...newBlogCat, name: e.target.value })} />
                <input className="adm-input" style={{ maxWidth: 200 }} placeholder="Tên tiếng Anh (EN)"
                  value={newBlogCat.en_name} onChange={(e) => setNewBlogCat({ ...newBlogCat, en_name: e.target.value })} />
                <button type="submit" className="adm-btn adm-btn--outline adm-btn--sm">Thêm danh mục</button>
              </form>
              <div className="d-flex flex-wrap adm-gap-2">
                {blogCats.map((c) => (
                  <span key={c.id} className="adm-badge adm-badge--muted d-inline-flex align-items-center adm-gap-1">
                    {c.name}
                    <button type="button" className="btn btn-link p-0 text-danger" style={{ fontSize: 12 }} onClick={() => handleDeleteBlogCat(c.id)}>×</button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="adm-card">
          <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="adm-card__title">Bài viết
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({filteredPosts.length})</span>
            </span>
            <div className="adm-search-wrap">
              <i className="fas fa-search adm-search-icon" />
              <input className="adm-input adm-input--search" placeholder="Tìm bài viết..."
                value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          {loading ? <LoadingSpinner /> : filteredPosts.length === 0 ? (
            <EmptyState icon="fa-blog" text="Chưa có bài viết nào" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Tiêu đề</th>
                    <th>Tóm tắt</th>
                    <th>Ngày tạo</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPosts.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {p.image_url && (
                          <img src={resolveImage(p.image_url)} alt=""
                            style={{ width: 44, height: 32, objectFit: 'cover', borderRadius: 4,
                              marginRight: 10, verticalAlign: 'middle' }}
                            onError={(e) => { e.target.style.display = 'none'; }} />
                        )}
                        <span style={{ fontWeight: 500 }}>{p.title}</span>
                      </td>
                      <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                        color: 'var(--adm-text-muted)', fontSize: 13 }}>
                        {p.excerpt || '—'}
                      </td>
                      <td className="adm-nowrap" style={{ color: 'var(--adm-text-muted)', fontSize: 13 }}>
                        {fmtDT(p.created_at)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${p.is_published ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                          {p.is_published ? 'Đã đăng' : 'Nháp'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                          <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon"
                            title="Sửa" onClick={() => { setEditing(p); setModal('blog'); }}>
                            <i className="fas fa-pen" />
                          </button>
                          <button className="adm-btn adm-btn--danger adm-btn--sm adm-btn--icon"
                            title="Xóa" onClick={() => setConfirm(p)}>
                            <i className="fas fa-trash" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </div>
      )}

      {/* ── EVENTS TAB ── */}
      {tab === 'events' && (
        <div className="adm-card">
          <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="adm-card__title">Sự kiện
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({filteredEvents.length})</span>
            </span>
            <div className="adm-search-wrap">
              <i className="fas fa-search adm-search-icon" />
              <input className="adm-input adm-input--search" placeholder="Tìm sự kiện..."
                value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>
          {loading ? <LoadingSpinner /> : filteredEvents.length === 0 ? (
            <EmptyState icon="fa-calendar-alt" text="Chưa có sự kiện nào" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Sự kiện</th>
                    <th>Ngày / giờ</th>
                    <th>Địa điểm</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEvents.map((ev) => (
                    <tr key={ev.id}>
                      <td>
                        {ev.image_url && (
                          <img src={resolveImage(ev.image_url)} alt=""
                            style={{ width: 44, height: 32, objectFit: 'cover', borderRadius: 4,
                              marginRight: 10, verticalAlign: 'middle' }}
                            onError={(e) => { e.target.style.display = 'none'; }} />
                        )}
                        <span style={{ fontWeight: 500 }}>{ev.title}</span>
                      </td>
                      <td className="adm-nowrap" style={{ fontSize: 13 }}>
                        {ev.event_date ? new Date(ev.event_date).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—'}
                      </td>
                      <td style={{ color: 'var(--adm-text-muted)' }}>{ev.location || '—'}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${ev.is_published ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                          {ev.is_published ? 'Công khai' : 'Nháp'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="adm-btn adm-btn--outline adm-btn--sm adm-btn--icon"
                          title="Sửa" onClick={() => { setEditing(ev); setModal('event'); }}>
                          <i className="fas fa-pen" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── GALLERY TAB ── */}
      {tab === 'gallery' && (
        <div>
          <div className="adm-card mb-4">
            <div className="adm-card__header">
              <span className="adm-card__title">Danh mục thư viện ảnh ({galleryCats.length})</span>
            </div>
            <div className="adm-card__body">
              <form onSubmit={handleCreateGalleryCat} className="d-flex flex-wrap adm-gap-2 mb-3">
                <input className="adm-input" style={{ maxWidth: 180 }} placeholder="Tên danh mục (VI)"
                  value={newGalCat.name} onChange={(e) => setNewGalCat({ ...newGalCat, name: e.target.value })} />
                <input className="adm-input" style={{ maxWidth: 140 }} placeholder="Slug (vd: food)"
                  value={newGalCat.slug} onChange={(e) => setNewGalCat({ ...newGalCat, slug: e.target.value })} />
                <input className="adm-input" style={{ maxWidth: 180 }} placeholder="Tên tiếng Anh (EN)"
                  value={newGalCat.en_name} onChange={(e) => setNewGalCat({ ...newGalCat, en_name: e.target.value })} />
                <button type="submit" className="adm-btn adm-btn--outline adm-btn--sm">Thêm danh mục</button>
              </form>
              <div className="d-flex flex-wrap adm-gap-2">
                {galleryCats.map((c) => (
                  <span key={c.id} className="adm-badge adm-badge--muted d-inline-flex align-items-center adm-gap-1">
                    {c.name} ({c.slug})
                    <button type="button" className="btn btn-link p-0 text-danger" style={{ fontSize: 12 }} onClick={() => handleDeleteGalleryCat(c.id)}>×</button>
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="adm-card">
            <div className="adm-card__header">
              <span className="adm-card__title">Thư viện ảnh
                <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({gallery.length})</span>
              </span>
            </div>
            {loading ? <LoadingSpinner /> : gallery.length === 0 ? (
              <EmptyState icon="fa-images" text="Chưa có ảnh nào trong thư viện" />
            ) : (
              <div className="adm-card__body">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12 }}>
                  {gallery.map((img) => (
                    <div key={img.id} style={{ borderRadius: 8, overflow: 'hidden', background: 'var(--adm-bg)',
                      border: '1px solid var(--adm-border)', position: 'relative' }}>
                      <img
                        src={resolveImage(img.image_url || img.url)}
                        alt={img.title || img.caption || ''}
                        style={{ width: '100%', height: 110, objectFit: 'cover', display: 'block' }}
                        onError={(e) => { e.target.src = ''; e.target.style.background = '#eee'; }}
                      />
                      <div style={{ padding: '6px 8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <span style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {img.title || img.caption || `#${img.id}`}
                        </span>
                        <div className="d-flex adm-gap-1">
                          <button type="button" className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => { setEditing(img); setModal('gallery'); }}>Sửa</button>
                          <button type="button" className="adm-btn adm-btn--danger adm-btn--sm" onClick={() => handleDeleteGalleryImage(img.id)}>×</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── COMMENTS TAB ── */}
      {tab === 'comments' && (
        <div className="adm-card">
          <div className="adm-card__header">
            <span className="adm-card__title">Kiểm duyệt bình luận Blog ({comments.length})</span>
          </div>
          {loading ? <LoadingSpinner /> : comments.length === 0 ? (
            <EmptyState icon="fa-comments" text="Chưa có bình luận nào" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Bài viết</th>
                    <th>Tác giả</th>
                    <th>Nội dung</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {comments.map((c) => (
                    <tr key={c.id}>
                      <td>{c.post_title || `#${c.post_id}`}</td>
                      <td>{c.author_name}</td>
                      <td style={{ maxWidth: 260 }}>{c.content}</td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${c.is_approved ? 'adm-badge--success' : 'adm-badge--warn'}`}>
                          {c.is_approved ? 'Đã duyệt' : 'Chờ duyệt'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="d-flex justify-content-end adm-gap-1">
                          <button type="button" className="adm-btn adm-btn--outline adm-btn--sm"
                            onClick={() => handleModerateComment(c.id, !c.is_approved)}>
                            {c.is_approved ? 'Từ chối' : 'Duyệt'}
                          </button>
                          <button type="button" className="adm-btn adm-btn--danger adm-btn--sm"
                            onClick={() => handleDeleteComment(c.id)}>
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── REVIEWS TAB ── */}
      {tab === 'reviews' && (
        <div className="adm-card">
          <div className="adm-card__header">
            <span className="adm-card__title">Quản lý đánh giá ({reviews.length})</span>
          </div>
          {loading ? <LoadingSpinner /> : reviews.length === 0 ? (
            <EmptyState icon="fa-star" text="Chưa có đánh giá nào" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Khách hàng</th>
                    <th>Sao</th>
                    <th>Nội dung & Dịch EN</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                    <th style={{ textAlign: 'right' }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.map((r) => (
                    <tr key={r.id}>
                      <td>{r.full_name}</td>
                      <td>{r.rating}/5</td>
                      <td style={{ minWidth: 240 }}>
                        <div>{r.content}</div>
                        <div className="d-flex adm-gap-1 mt-1">
                          <input
                            className="adm-input"
                            style={{ fontSize: 12, padding: '2px 8px' }}
                            placeholder="Bản dịch tiếng Anh..."
                            value={reviewEnMap[r.id] ?? ''}
                            onChange={(e) => setReviewEnMap({ ...reviewEnMap, [r.id]: e.target.value })}
                          />
                          <button type="button" className="adm-btn adm-btn--outline adm-btn--sm" onClick={() => handleSaveReviewEn(r.id)}>
                            Lưu EN
                          </button>
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${r.is_published ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                          {r.is_published ? 'Đang hiện' : 'Ẩn'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="d-flex justify-content-end adm-gap-1">
                          <button type="button" className="adm-btn adm-btn--outline adm-btn--sm"
                            onClick={() => handlePublishReview(r.id, !r.is_published)}>
                            {r.is_published ? 'Bỏ duyệt' : 'Duyệt'}
                          </button>
                          <button type="button" className="adm-btn adm-btn--danger adm-btn--sm"
                            onClick={() => handleDeleteReview(r.id)}>
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ── SETTINGS TAB ── */}
      {tab === 'settings' && <SettingsTab />}

      {/* ── NEWSLETTER TAB ── */}
      {tab === 'newsletter' && (
        <div className="adm-card">
          <div className="adm-card__header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <span className="adm-card__title">Người đăng ký Newsletter
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({newsletter.meta?.total ?? newsletter.items?.length ?? 0})</span>
            </span>
            <div className="d-flex align-items-center adm-gap-2">
              <input className="adm-input" style={{ width: 200 }} placeholder="Tìm email..."
                value={newsSearch} onChange={(e) => { setNewsSearch(e.target.value); setNewsPage(1); }} />
              <button type="button" className="adm-btn adm-btn--outline adm-btn--sm" onClick={handleExportNewsletterCsv}>
                <i className="fas fa-download" aria-hidden="true" /> Xuất CSV
              </button>
            </div>
          </div>
          {loading ? <LoadingSpinner /> : (newsletter.items || []).length === 0 ? (
            <EmptyState icon="fa-envelope" text="Chưa có người đăng ký" />
          ) : (
            <>
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Ngày đăng ký</th>
                      <th style={{ textAlign: 'center' }}>Trạng thái</th>
                      <th style={{ textAlign: 'right' }}>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(newsletter.items || []).map((sub) => (
                      <tr key={sub.id || sub.email}>
                        <td style={{ fontWeight: 500 }}>{sub.email}</td>
                        <td className="adm-nowrap" style={{ fontSize: 13, color: 'var(--adm-text-muted)' }}>
                          {fmtDT(sub.created_at || sub.subscribed_at)}
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`adm-badge ${sub.is_active !== false ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                            {sub.is_active !== false ? 'Đang theo dõi' : 'Đã hủy'}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {sub.is_active !== false && (
                            <button type="button" className="adm-btn adm-btn--outline adm-btn--sm"
                              onClick={() => handleUnsubscribe(sub.email)}>
                              Hủy đăng ký
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={newsPage} total={newsletter.meta?.total ?? 0} pageSize={15} onChange={setNewsPage} />
            </>
          )}
        </div>
      )}

      {/* Modals */}
      {modal === 'blog'  && <BlogModal  post={editing}  onSave={afterSave} onClose={closeModal} />}
      {modal === 'event' && <EventModal event={editing} onSave={afterSave} onClose={closeModal} />}
      {modal === 'gallery' && <GalleryModal image={editing} categories={galleryCats} onSave={afterSave} onClose={closeModal} />}

      {/* Delete blog confirm */}
      {confirm && (
        <ConfirmModal
          title="Xóa bài viết"
          message={`Xóa bài viết "${confirm.title}"? Hành động này không thể hoàn tác.`}
          confirmLabel="Xóa"
          onConfirm={handleDeleteBlog}
          onCancel={() => setConfirm(null)}
          loading={acting}
        />
      )}
    </div>
  );
}
