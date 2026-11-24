// src/pages/BlogDetail.jsx
import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getImage } from '../utils/images';
import { useLanguage } from '../i18n/languageContext';
import {
  getBlogPostBySlug,
  getBlogCategories,
  getMostViewedPosts,
  getBlogArchive,
  getPostComments,
  createBlogComment,
} from '../services/blogService';

// ── Helpers (giống Blog.jsx) ──────────────────────────────────────────────────

function formatDate(dateStr, lang = 'vi') {
  if (!dateStr) return { day: '--', monthYear: '--', dateFull: '--' };
  const d = new Date(dateStr);
  if (isNaN(d)) return { day: '--', monthYear: '--', dateFull: '--' };
  const locale = lang === 'en' ? 'en-US' : 'vi-VN';
  return {
    day: String(d.getDate()).padStart(2, '0'),
    monthYear: d.toLocaleDateString(locale, { month: 'short', year: 'numeric' }),
    dateFull: d.toLocaleDateString(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
  };
}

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

// ── Component ──────────────────────────────────────────────────────────────────

export default function BlogDetail() {
  const { t, lang } = useLanguage();
  const { slug } = useParams();          // route: /Blog/:slug
  const navigate = useNavigate();

  // ── Post state ───────────────────────────────────────────────────────────────
  const [post, setPost] = useState(null);
  const [postLoading, setPostLoading] = useState(true);
  const [postError, setPostError] = useState(false);

  // ── Sidebar state ────────────────────────────────────────────────────────────
  const [categories, setCategories] = useState([]);
  const [popularPosts, setPopularPosts] = useState([]);
  const [archives, setArchives] = useState([]);

  // ── Comments state ───────────────────────────────────────────────────────────
  const [comments, setComments] = useState([]);
  const [commentsLoading, setCommentsLoading] = useState(false);
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [commentFeedback, setCommentFeedback] = useState(null);

  // ── Comment form state ───────────────────────────────────────────────────────
  const [searchTerm, setSearchTerm] = useState('');
  const [commentData, setCommentData] = useState({
    comment: '',
    name: '',
    email: '',
    website: '',
  });

  // ── Fetch bài viết theo slug ─────────────────────────────────────────────────
  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setPostLoading(true);
    setPostError(false);

    getBlogPostBySlug({ slug, lang, signal: controller.signal })
      .then((data) => {
        if (!data) {
          setPostError(true);
        } else {
          setPost(data);
        }
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.name === 'AbortError') return;
        console.error('Error fetching blog post:', err);
        setPostError(true);
      })
      .finally(() => setPostLoading(false));

    return () => controller.abort();
  }, [slug, lang]);

  // ── Fetch danh sách bình luận đã duyệt theo slug ─────────────────────────────
  useEffect(() => {
    if (!slug) return;
    const controller = new AbortController();
    setCommentsLoading(true);

    getPostComments({ slug, signal: controller.signal })
      .then((data) => {
        setComments(Array.isArray(data) ? data : []);
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.name === 'AbortError') return;
        console.error('Error fetching comments:', err);
      })
      .finally(() => setCommentsLoading(false));

    return () => controller.abort();
  }, [slug]);

  // ── Fetch sidebar data ───────────────────────────────────────────────────────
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

  // ── Comment handlers ─────────────────────────────────────────────────────────
  const handleCommentChange = (e) => {
    setCommentData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleCommentSubmit = async (e) => {
    e.preventDefault();
    if (!post?.id) return;
    setCommentSubmitting(true);
    setCommentFeedback(null);

    try {
      await createBlogComment({
        post_id: post.id,
        author_name: commentData.name,
        content: commentData.comment,
      });

      setCommentFeedback({
        type: 'success',
        message:
          lang === 'en'
            ? 'Thank you! Your comment has been submitted and is awaiting approval.'
            : 'Cảm ơn bạn! Bình luận của bạn đã được gửi và đang chờ kiểm duyệt trước khi hiển thị.',
      });
      setCommentData({ comment: '', name: '', email: '', website: '' });
    } catch (err) {
      console.error('Error submitting comment:', err);
      setCommentFeedback({
        type: 'error',
        message:
          lang === 'en'
            ? 'Failed to submit comment. Please try again later.'
            : 'Gửi bình luận thất bại. Vui lòng thử lại sau.',
      });
    } finally {
      setCommentSubmitting(false);
    }
  };

  // ── Lấy thông tin ngày tháng từ post ────────────────────────────────────────
  const { day, monthYear, dateFull } = post
    ? formatDate(post.published_at, lang)
    : { day: '--', monthYear: '--', dateFull: '--' };

  // ── Lấy URL ảnh chính ────────────────────────────────────────────────────────
  const imageUrl = post?.image_url
    ? post.image_url.startsWith('http')
      ? post.image_url
      : getImage(post.image_url)
    : getImage('blog-05.jpg');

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
        {/* Breadcrumb */}
        <div className="bread-crumb bo5-b p-t-17 p-b-17">
          <div className="container">
            <Link to="/" className="txt27">
              {t('nav.home')}
            </Link>
            <span className="txt29 m-l-10 m-r-10">/</span>
            <Link to="/Blog" className="txt27">
              {t('nav.blog')}
            </Link>
            {post && (
              <>
                <span className="txt29 m-l-10 m-r-10">/</span>
                <span className="txt29">{post.title}</span>
              </>
            )}
          </div>
        </div>

        <div className="container">
          <div className="row">
            {/* ── Main Content ──────────────────────────────────────────── */}
            <div className="col-md-8 col-lg-9">
              <div className="p-t-80 p-b-124 bo5-r p-r-50 h-full p-r-0-md bo-none-md">

                {/* Loading */}
                {postLoading && (
                  <div className="t-center p-t-50 p-b-50">
                    <span className="txt29">{t('common.loading') || 'Đang tải...'}</span>
                  </div>
                )}

                {/* Error / Not found */}
                {!postLoading && postError && (
                  <div className="t-center p-t-50 p-b-50">
                    <p className="txt29 m-b-20">
                      {t('blog.notFound') || 'Không tìm thấy bài viết.'}
                    </p>
                    <button
                      type="button"
                      className="btn3 flex-c-m size31 txt11 trans-0-4"
                      onClick={() => navigate('/Blog')}
                    >
                      {t('blog.backToBlog') || 'Quay lại Blog'}
                    </button>
                  </div>
                )}

                {/* Post content */}
                {!postLoading && !postError && post && (
                  <>
                    {/* Block4 */}
                    <div className="blo4 p-b-63">
                      <div className="pic-blo4 hov-img-zoom bo-rad-10 pos-relative">
                        <img src={imageUrl} alt={post.title || 'IMG-BLOG'} />

                        <div className="date-blo4 flex-col-c-m">
                          <span className="txt30 m-b-4">{day}</span>
                          <span className="txt31">{monthYear}</span>
                        </div>
                      </div>

                      <div className="text-blo4 p-t-33">
                        <h4 className="p-b-16">
                          <span className="tit9">{post.title}</span>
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

                          {post.category_name && (
                            <span>
                              {post.category_name}
                              <span className="m-r-6 m-l-4">|</span>
                            </span>
                          )}

                          <span>
                            {comments.length || post.comment_count || 0}{' '}
                            {(comments.length || post.comment_count || 0) === 1
                              ? lang === 'en' ? 'Comment' : 'Bình luận'
                              : lang === 'en' ? 'Comments' : 'Bình luận'}
                          </span>
                        </div>

                        {/* Nội dung bài viết */}
                        {post.content ? (
                          <div
                            className="blog-content"
                            dangerouslySetInnerHTML={{ __html: post.content }}
                          />
                        ) : post.excerpt ? (
                          <p className="p-b-25">{post.excerpt}</p>
                        ) : null}
                      </div>
                    </div>

                    {/* ── Comments Section ────────────────────────────────────── */}
                    <div className="blog-comments-area">
                      <h4 className="txt33 p-b-25">
                        {comments.length}{' '}
                        {comments.length === 1
                          ? lang === 'en' ? 'Comment' : 'Bình luận'
                          : lang === 'en' ? 'Comments' : 'Bình luận'}
                      </h4>

                      {commentsLoading ? (
                        <div className="t-center p-t-30 p-b-30">
                          <span className="txt29">{t('common.loading') || 'Đang tải...'}</span>
                        </div>
                      ) : comments.length > 0 ? (
                        <ul className="comment-list">
                          {comments.map((cmt) => {
                            const cmtDate = formatDate(cmt.created_at, lang).dateFull;
                            const initial = (cmt.author_name || 'U').trim().charAt(0).toUpperCase();
                            return (
                              <li key={cmt.id} className="comment-item">
                                <div className="comment-avatar">
                                  <span>{initial}</span>
                                </div>
                                <div className="comment-body">
                                  <div className="comment-header">
                                    <span className="comment-author-name">{cmt.author_name}</span>
                                    <span className="comment-date">{cmtDate}</span>
                                  </div>
                                  <p className="comment-text">{cmt.content}</p>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <div className="comment-empty">
                          <p className="txt29">
                            {lang === 'en'
                              ? 'No comments yet. Be the first to leave a comment!'
                              : 'Chưa có bình luận nào. Hãy là người đầu tiên để lại bình luận!'}
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Leave a comment */}
                    <form
                      className="leave-comment p-t-10"
                      onSubmit={handleCommentSubmit}
                    >
                      <h4 className="txt33 p-b-14">{t('blog.leaveComment')}</h4>

                      <p>{t('blog.commentNote')}</p>

                      {commentFeedback && (
                        <div
                          className={`comment-alert comment-alert-${commentFeedback.type} m-t-20`}
                        >
                          {commentFeedback.message}
                        </div>
                      )}

                      <textarea
                        className="bo-rad-10 size29 bo2 txt10 p-l-20 p-t-15 m-b-10 m-t-40 bgwhite"
                        name="comment"
                        placeholder={t('blog.commentPlaceholder')}
                        value={commentData.comment}
                        onChange={handleCommentChange}
                        required
                        disabled={commentSubmitting}
                      />

                      <div className="size30 bo2 bo-rad-10 m-t-3 m-b-20 bgwhite">
                        <input
                          className="bo-rad-10 sizefull txt10 p-l-20 border-0"
                          type="text"
                          name="name"
                          placeholder={t('blog.namePlaceholder')}
                          value={commentData.name}
                          onChange={handleCommentChange}
                          required
                          disabled={commentSubmitting}
                        />
                      </div>

                      <div className="size30 bo2 bo-rad-10 m-t-3 m-b-20 bgwhite">
                        <input
                          className="bo-rad-10 sizefull txt10 p-l-20 border-0"
                          type="email"
                          name="email"
                          placeholder={t('blog.emailPlaceholder')}
                          value={commentData.email}
                          onChange={handleCommentChange}
                          disabled={commentSubmitting}
                        />
                      </div>

                      <div className="size30 bo2 bo-rad-10 m-t-3 m-b-30 bgwhite">
                        <input
                          className="bo-rad-10 sizefull txt10 p-l-20 border-0"
                          type="text"
                          name="website"
                          placeholder={t('blog.websitePlaceholder')}
                          value={commentData.website}
                          onChange={handleCommentChange}
                          disabled={commentSubmitting}
                        />
                      </div>

                      <button
                        type="submit"
                        className="btn3 flex-c-m size31 txt11 trans-0-4"
                        disabled={commentSubmitting}
                      >
                        {commentSubmitting
                          ? lang === 'en'
                            ? 'Submitting...'
                            : 'Đang gửi...'
                          : t('blog.postComment')}
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>

            {/* ── Sidebar (đồng bộ với Blog.jsx) ──────────────────────── */}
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
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchTerm.trim()) {
                        navigate(`/Blog?search=${encodeURIComponent(searchTerm.trim())}`);
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="btn-search-sidebar2 flex-c-m ti-search trans-0-4 border-0 bg-transparent"
                    aria-label={t('common.search')}
                    onClick={() => {
                      if (searchTerm.trim()) {
                        navigate(`/Blog?search=${encodeURIComponent(searchTerm.trim())}`);
                      }
                    }}
                  >
                    <i className="fa fa-search" aria-hidden="true" />
                  </button>
                </div>

                {/* Categories */}
                <div className="categories">
                  <h4 className="txt33 bo5-b p-b-35 p-t-58">{t('blog.categories')}</h4>
                  <ul>
                    {categories.map((cat) => (
                      <li key={cat.id} className="bo5-b p-t-8 p-b-8">
                        <Link
                          to={`/Blog?category=${cat.slug}`}
                          className="txt27"
                        >
                          {cat.name}
                          {cat.post_count !== undefined && (
                            <span className="m-l-6 txt29">({cat.post_count})</span>
                          )}
                        </Link>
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
                      const { dateFull: itemDate } = formatDate(item.published_at, lang);
                      const itemImg = item.image_url
                        ? item.image_url.startsWith('http')
                          ? item.image_url
                          : getImage(item.image_url)
                        : getImage('blog-11.jpg');
                      return (
                        <li key={item.id} className="flex-w m-b-25">
                          <div className="size16 bo-rad-10 wrap-pic-w of-hidden m-r-18">
                            <Link to={`/Blog/${item.slug}`}>
                              <img src={itemImg} alt={item.title || 'Popular post'} />
                            </Link>
                          </div>

                          <div className="size28">
                            <Link
                              to={`/Blog/${item.slug}`}
                              className="dis-block txt28 m-b-8"
                            >
                              {item.title}
                            </Link>
                            <span className="txt14">{itemDate}</span>
                          </div>
                        </li>
                      );
                    })}
                    {popularPosts.length === 0 && (
                      <li className="txt29">
                        {t('blog.noPost') || 'Chưa có bài viết'}
                      </li>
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
                      <li className="txt29">
                        {t('blog.noArchive') || 'Chưa có dữ liệu'}
                      </li>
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
