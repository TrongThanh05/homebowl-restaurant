// src/pages/Blog.jsx
import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { getImage } from '../utils/images';
import { useLanguage } from '../i18n/languageContext';
import {
  getBlogPosts,
  getBlogCategories,
  getMostViewedPosts,
  getBlogArchive,
} from '../services/blogService';

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Định dạng ngày từ ISO string → { day, monthYear, dateFull }
 * Fallback gracefully nếu published_at là null/undefined
 */
function formatDate(dateStr, lang = 'vi') {
  if (!dateStr) return { day: '--', monthYear: '--', dateFull: '--' };
  const d = new Date(dateStr);
  if (isNaN(d)) return { day: '--', monthYear: '--', dateFull: '--' };
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  return {
    day: String(d.getDate()).padStart(2, '0'),
    monthYear: d.toLocaleDateString(locale, { month: 'short', year: 'numeric' }),
    dateFull: d.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' }),
  };
}

/**
 * Định dạng archive { year, month, post_count } → chuỗi hiển thị
 */
const MONTH_NAMES_VI = [
  '', 'Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4',
  'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8',
  'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12',
];
const MONTH_NAMES_EN = [
  '', 'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
function formatArchiveLabel(arch, lang = 'vi') {
  const names = lang === 'en' ? MONTH_NAMES_EN : MONTH_NAMES_VI;
  return `${names[arch.month] || arch.month} ${arch.year}`;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function Blog() {
  const { t, lang } = useLanguage();

  // State
  const [posts, setPosts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [popularPosts, setPopularPosts] = useState([]);
  const [archives, setArchives] = useState([]);

  const [meta, setMeta] = useState({ page: 1, pageSize: 6, total: 0 });
  const [page, setPage] = useState(1);
  const [activeCategorySlug, setActiveCategorySlug] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  // ── Fetch posts (phụ thuộc: lang, page, activeCategorySlug) ───────────────
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    getBlogPosts({
      page,
      pageSize: 6,
      lang,
      categorySlug: activeCategorySlug,
      signal: controller.signal,
    })
      .then((data) => {
        setPosts(data.items || []);
        setMeta(data.meta || { page, pageSize: 6, total: 0 });
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.name === 'AbortError') return;
        console.error('Error fetching blog posts:', err);
        setPosts([]);
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [lang, page, activeCategorySlug]);

  // ── Fetch sidebar data (phụ thuộc: lang) ─────────────────────────────────
  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      getBlogCategories({ lang, signal: controller.signal }),
      getMostViewedPosts({ limit: 5, lang, signal: controller.signal }),
      getBlogArchive({ signal: controller.signal }),
    ])
      .then(([cats, popular, arch]) => {
        setCategories(cats);
        setPopularPosts(popular);
        setArchives(arch);
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.name === 'AbortError') return;
        console.error('Error fetching blog sidebar:', err);
      });

    return () => controller.abort();
  }, [lang]);

  // ── Reset page khi đổi category ──────────────────────────────────────────
  const handleCategoryClick = useCallback((slug) => {
    setActiveCategorySlug((prev) => (prev === slug ? null : slug));
    setPage(1);
  }, []);

  // ── Lọc client-side theo search term ─────────────────────────────────────
  const filteredPosts = searchTerm.trim()
    ? posts.filter((p) =>
        (p.title || '').toLowerCase().includes(searchTerm.toLowerCase())
      )
    : posts;

  // ── Tính số trang ─────────────────────────────────────────────────────────
  const totalPages = Math.max(1, Math.ceil((meta.total || 0) / (meta.pageSize || 6)));

  return (
    <>
      {/* Title Page */}
      <section
        className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-15 p-r-15"
        style={{ backgroundImage: `url(${getImage('bg-title-page-03.jpg')})` }}
      >
        <h2 className="tit6 t-center">{t('blog.pageTitle')}</h2>
      </section>

      {/* Content page */}
      <section>
        <div className="bread-crumb bo5-b p-t-17 p-b-17">
          <div className="container">
            <Link to="/" className="txt27">
              {t('nav.home')}
            </Link>
            <span className="txt29 m-l-10 m-r-10">/</span>
            <span className="txt29">{t('nav.blog')}</span>
          </div>
        </div>

        <div className="container">
          <div className="row">
            {/* ── Main Blog List ─────────────────────────────────────────── */}
            <div className="col-md-8 col-lg-9">
              <div className="p-t-80 p-b-124 bo5-r h-full p-r-50 p-r-0-md bo-none-md">
                {loading ? (
                  <div className="t-center p-t-50 p-b-50">
                    <span className="txt29">{t('common.loading') || 'Đang tải...'}</span>
                  </div>
                ) : filteredPosts.length === 0 ? (
                  <div className="t-center p-t-50 p-b-50">
                    <span className="txt29">{t('blog.noPost') || 'Chưa có bài viết nào.'}</span>
                  </div>
                ) : (
                  filteredPosts.map((post) => {
                    const { day, monthYear, dateFull } = formatDate(post.published_at, lang);
                    return (
                      <div key={post.id} className="blo4 p-b-63">
                        <div className="pic-blo4 hov-img-zoom bo-rad-10 pos-relative">
                          <Link to={`/Blog/${post.slug}`}>
                            <img
                              src={
                                post.image_url
                                  ? (post.image_url.startsWith('http')
                                      ? post.image_url
                                      : getImage(post.image_url))
                                  : getImage('blog-05.jpg')
                              }
                              alt={post.title || 'Blog'}
                            />
                          </Link>

                          <div className="date-blo4 flex-col-c-m">
                            <span className="txt30 m-b-4">{day}</span>
                            <span className="txt31">{monthYear}</span>
                          </div>
                        </div>

                        <div className="text-blo4 p-t-33">
                          <h4 className="p-b-16">
                            <Link to={`/Blog/${post.slug}`} className="tit9">
                              {post.title}
                            </Link>
                          </h4>

                          <div className="txt32 flex-w p-b-24">
                            {post.author_name && (
                              <span>
                                by {post.author_name}
                                <span className="m-r-6 m-l-4">|</span>
                              </span>
                            )}

                            <span>
                              {dateFull}
                              <span className="m-r-6 m-l-4">|</span>
                            </span>

                            {post.comment_count !== undefined && (
                              <span>
                                {post.comment_count}{' '}
                                {lang === 'en' ? 'Comments' : 'Bình luận'}
                              </span>
                            )}
                          </div>

                          {post.excerpt && <p>{post.excerpt}</p>}

                          <Link
                            to={`/Blog/${post.slug}`}
                            className="dis-block txt4 m-t-30"
                          >
                            {t('common.readMore')}
                            <i
                              className="fa fa-long-arrow-right m-l-10"
                              aria-hidden="true"
                            ></i>
                          </Link>
                        </div>
                      </div>
                    );
                  })
                )}

                {/* ── Pagination ─────────────────────────────────────────── */}
                {!loading && totalPages > 1 && (
                  <div className="pagination flex-l-m flex-w m-l--6 p-t-25">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                      <button
                        key={p}
                        type="button"
                        className={`item-pagination flex-c-m trans-0-4 border-0 ${
                          page === p ? 'active-pagination' : ''
                        }`}
                        onClick={() => setPage(p)}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* ── Sidebar ───────────────────────────────────────────────── */}
            <div className="col-md-4 col-lg-3">
              <div className="sidebar2 p-t-80 p-b-80 p-l-20 p-l-0-md p-t-0-md">
                {/* Search */}
                <div className="search-sidebar2 size12 bo2 pos-relative">
                  <input
                    className="input-search-sidebar2 txt10 p-l-20 p-r-55"
                    type="text"
                    name="search"
                    placeholder={t('common.search')}
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-search-sidebar2 flex-c-m ti-search trans-0-4 border-0 bg-transparent"
                    aria-label={t('common.search')}
                  >
                    <i className="fa fa-search" aria-hidden="true"></i>
                  </button>
                </div>

                {/* Categories */}
                <div className="categories">
                  <h4 className="txt33 bo5-b p-b-35 p-t-58">{t('blog.categories')}</h4>
                  <ul>
                    {categories.map((cat) => (
                      <li key={cat.id} className="bo5-b p-t-8 p-b-8">
                        <button
                          type="button"
                          className={`txt27 border-0 bg-transparent p-0 ${
                            activeCategorySlug === cat.slug ? 'color1' : ''
                          }`}
                          onClick={() => handleCategoryClick(cat.slug)}
                          style={{ cursor: 'pointer' }}
                        >
                          {cat.name}
                          {cat.post_count !== undefined && (
                            <span className="m-l-6 txt29">({cat.post_count})</span>
                          )}
                        </button>
                      </li>
                    ))}
                    {categories.length === 0 && (
                      <li className="txt29 p-t-8">
                        {t('blog.noCategory') || 'Chưa có danh mục'}
                      </li>
                    )}
                  </ul>
                </div>

                {/* Most Popular */}
                <div className="popular">
                  <h4 className="txt33 p-b-35 p-t-58">{t('blog.popular')}</h4>
                  <ul>
                    {popularPosts.map((item) => {
                      const { dateFull } = formatDate(item.published_at, lang);
                      return (
                        <li key={item.id} className="flex-w m-b-25">
                          <div className="size16 bo-rad-10 wrap-pic-w of-hidden m-r-18">
                            <Link to={`/Blog/${item.slug}`}>
                              <img
                                src={
                                  item.image_url
                                    ? (item.image_url.startsWith('http')
                                        ? item.image_url
                                        : getImage(item.image_url))
                                    : getImage('blog-11.jpg')
                                }
                                alt={item.title || 'Popular post'}
                              />
                            </Link>
                          </div>

                          <div className="size28">
                            <Link to={`/Blog/${item.slug}`} className="dis-block txt28 m-b-8">
                              {item.title}
                            </Link>
                            <span className="txt14">{dateFull}</span>
                          </div>
                        </li>
                      );
                    })}
                    {popularPosts.length === 0 && (
                      <li className="txt29">{t('blog.noPost') || 'Chưa có bài viết'}</li>
                    )}
                  </ul>
                </div>

                {/* Archive */}
                <div className="archive">
                  <h4 className="txt33 p-b-20 p-t-43">{t('blog.archive')}</h4>
                  <ul>
                    {archives.map((arch, idx) => (
                      <li key={idx} className="flex-sb-m p-t-8 p-b-8">
                        <span className="txt27">{formatArchiveLabel(arch, lang)}</span>
                        <span className="txt29">({arch.post_count})</span>
                      </li>
                    ))}
                    {archives.length === 0 && (
                      <li className="txt29">{t('blog.noArchive') || 'Chưa có dữ liệu'}</li>
                    )}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
