// src/admin/pages/CmsPage.jsx
// Nội dung website: Blog, Sự kiện, Thư viện ảnh, Cài đặt chung, Newsletter

import { useState, useEffect, useCallback } from 'react';
import adminApi from '../services/adminApi.js';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import AlertBox from '../components/AlertBox.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ConfirmModal from '../components/ConfirmModal.jsx';
import BilingualTabs from '../components/BilingualTabs.jsx';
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
      if (savedId && (enForm.title.trim() || enForm.content.trim())) {
        await adminApi.put(`/blog-posts/${savedId}/translations/en`, {
          title: enForm.title.trim() || viForm.title.trim(),
          content: enForm.content.trim() || null,
        }).catch(() => {}); // best-effort
      }
      onSave();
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
      <div className="adm-form-group">
        <label className="adm-label">URL ảnh bìa</label>
        <input className="adm-input" value={viForm.image_url}
          onChange={(e) => setVI({ ...viForm, image_url: e.target.value })}
          disabled={saving} placeholder="https://..." />
      </div>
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
          <BilingualTabs viContent={viContent} enContent={enContent} />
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
          <div className="adm-form-group">
            <label className="adm-label">URL ảnh</label>
            <input className="adm-input" value={form.image_url}
              onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              disabled={saving} placeholder="https://..." />
          </div>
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

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CmsPage() {
  const [tab, setTab]           = useState('blog');
  const [posts, setPosts]       = useState([]);
  const [events, setEvents]     = useState([]);
  const [gallery, setGallery]   = useState([]);
  const [newsletter, setNewsletter] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState('');
  const [search, setSearch]     = useState('');
  const [modal, setModal]       = useState(null); // 'blog' | 'event'
  const [editing, setEditing]   = useState(null);
  const [confirm, setConfirm]   = useState(null);
  const [acting, setActing]     = useState(false);

  const load = useCallback(() => {
    let active = true;
    async function fetchAll() {
      if (active) setLoading(true);
      if (active) setError('');
      const results = await Promise.allSettled([
        adminApi.get('/blog-posts'),
        adminApi.get('/events/all'),
        adminApi.get('/gallery/all'),
        adminApi.get('/newsletter-subscribers'),
      ]);
      if (!active) return;
      const [blogRes, eventRes, galleryRes, newsRes] = results;
      setPosts(blogRes.status  === 'fulfilled' ? (Array.isArray(blogRes.value.data?.data)    ? blogRes.value.data.data    : []) : []);
      setEvents(eventRes.status === 'fulfilled' ? (Array.isArray(eventRes.value.data?.data)   ? eventRes.value.data.data   : []) : []);
      setGallery(galleryRes.status === 'fulfilled' ? (Array.isArray(galleryRes.value.data?.data) ? galleryRes.value.data.data : []) : []);
      setNewsletter(newsRes.status === 'fulfilled' ? (Array.isArray(newsRes.value.data?.data)   ? newsRes.value.data.data   : []) : []);
      if (results.every((r) => r.status === 'rejected')) {
        setError(results[0].reason?.response?.data?.error?.message || results[0].reason?.message || 'Không tải được nội dung CMS');
      }
      if (active) setLoading(false);
    }
    fetchAll();
    return () => { active = false; };
  }, []);

  useEffect(() => load(), [load]);

  function closeModal() { setModal(null); setEditing(null); }
  function afterSave()  { closeModal(); load(); }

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

  // Filter helpers
  const filteredPosts = posts.filter((p) =>
    !search || p.title?.toLowerCase().includes(search.toLowerCase())
  );
  const filteredEvents = events.filter((e) =>
    !search || e.title?.toLowerCase().includes(search.toLowerCase())
  );

  const TABS = [
    { key: 'blog',       label: 'Blog',         icon: 'fa-blog',           count: posts.length },
    { key: 'events',     label: 'Sự kiện',       icon: 'fa-calendar-alt',  count: events.length },
    { key: 'gallery',    label: 'Thư viện ảnh',  icon: 'fa-images',         count: gallery.length },
    { key: 'settings',   label: 'Cài đặt',       icon: 'fa-cog',            count: null },
    { key: 'newsletter', label: 'Newsletter',    icon: 'fa-envelope',       count: newsletter.length },
  ];

  return (
    <div>
      {/* Page header */}
      <div className="adm-page-header">
        <div className="adm-page-header__left">
          <h1 className="adm-page-title">Nội dung website</h1>
          <p className="adm-page-subtitle">Quản lý blog, sự kiện, thư viện ảnh và cài đặt chung</p>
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
        </div>
      </div>

      {error && <AlertBox type="error">{error}</AlertBox>}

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
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 12 }}>
                {gallery.map((img) => (
                  <div key={img.id} style={{ borderRadius: 8, overflow: 'hidden', background: 'var(--adm-bg)',
                    border: '1px solid var(--adm-border)', position: 'relative' }}>
                    <img
                      src={resolveImage(img.image_url || img.url)}
                      alt={img.caption || img.alt_text || ''}
                      style={{ width: '100%', height: 100, objectFit: 'cover', display: 'block' }}
                      onError={(e) => { e.target.src = ''; e.target.style.background = '#eee'; }}
                    />
                    {img.caption && (
                      <div style={{ padding: '6px 8px', fontSize: 11, color: 'var(--adm-text-muted)',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {img.caption}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── SETTINGS TAB ── */}
      {tab === 'settings' && <SettingsTab />}

      {/* ── NEWSLETTER TAB ── */}
      {tab === 'newsletter' && (
        <div className="adm-card">
          <div className="adm-card__header">
            <span className="adm-card__title">Người đăng ký Newsletter
              <span className="adm-text-muted" style={{ fontWeight: 400, marginLeft: 8 }}>({newsletter.length})</span>
            </span>
          </div>
          {loading ? <LoadingSpinner /> : newsletter.length === 0 ? (
            <EmptyState icon="fa-envelope" text="Chưa có người đăng ký" />
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Email</th>
                    <th>Họ tên</th>
                    <th>Ngày đăng ký</th>
                    <th style={{ textAlign: 'center' }}>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {newsletter.map((sub) => (
                    <tr key={sub.id || sub.email}>
                      <td style={{ fontWeight: 500 }}>{sub.email}</td>
                      <td>{sub.full_name || sub.name || <span className="adm-text-muted">—</span>}</td>
                      <td className="adm-nowrap" style={{ fontSize: 13, color: 'var(--adm-text-muted)' }}>
                        {fmtDT(sub.created_at || sub.subscribed_at)}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <span className={`adm-badge ${sub.is_active !== false ? 'adm-badge--success' : 'adm-badge--muted'}`}>
                          {sub.is_active !== false ? 'Đang theo dõi' : 'Đã hủy'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modals */}
      {modal === 'blog'  && <BlogModal  post={editing}  onSave={afterSave} onClose={closeModal} />}
      {modal === 'event' && <EventModal event={editing} onSave={afterSave} onClose={closeModal} />}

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
