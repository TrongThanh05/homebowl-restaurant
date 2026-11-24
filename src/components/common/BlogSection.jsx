import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/languageContext';
import { getImage } from '../../utils/images';
import { getMostViewedPosts } from '../../services/blogService';

/**
 * Định dạng ngày từ ISO string → chuỗi hiển thị theo ngôn ngữ
 */
function formatBlogDate(dateStr, lang = 'vi') {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const year = d.getFullYear();
  if (lang === 'en') {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day} ${months[d.getMonth()]} ${year}`;
  }
  return `${day}/${String(d.getMonth() + 1).padStart(2, '0')}/${year}`;
}

/**
 * Xử lý link ảnh bài viết (hỗ trợ url tuyệt đối hoặc ảnh trong asset)
 */
function resolvePostImage(imageUrl, index = 0) {
  if (imageUrl) {
    if (imageUrl.startsWith('http://') || imageUrl.startsWith('https://')) {
      return imageUrl;
    }
    return getImage(imageUrl);
  }
  const defaultImages = ['blog-01.jpg', 'blog-02.jpg', 'blog-03.jpg'];
  return getImage(defaultImages[index % defaultImages.length]);
}

const BlogSection = () => {
  const { t, lang } = useLanguage();
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);

    getMostViewedPosts({
      limit: 3,
      lang,
      signal: controller.signal,
    })
      .then((data) => {
        setPosts(Array.isArray(data) ? data.slice(0, 3) : []);
      })
      .catch((err) => {
        if (err.name === 'CanceledError' || err.name === 'AbortError') return;
        console.error('Error fetching popular blog posts for BlogSection:', err);
        setPosts([]);
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [lang]);

  return (
    <section className="section-blog bg-white p-t-115 p-b-123">
      <div className="container">
        <div className="title-section-ourmenu t-center m-b-22">
          <span className="tit2 t-center">{t('blogSection.subtitle')}</span>
          <h3 className="tit5 t-center m-t-2">{t('blogSection.title')}</h3>
        </div>

        <div className="row">
          {loading ? (
            <div className="col-12 t-center p-t-40 p-b-40">
              <span className="txt29">{t('common.loading') || 'Đang tải...'}</span>
            </div>
          ) : posts.length === 0 ? (
            <div className="col-12 t-center p-t-40 p-b-40">
              <span className="txt29">{t('blog.noPost') || 'Chưa có bài viết nào.'}</span>
            </div>
          ) : (
            posts.map((post, index) => {
              const postLink = `/Blog/${post.slug || post.id}`;
              return (
                <div key={post.id || post.slug || index} className="col-md-4 p-t-30">
                  <div className="blo1">
                    <div className="wrap-pic-blo1 bo-rad-10 hov-img-zoom pos-relative">
                      <Link to={postLink}>
                        <img
                          src={resolvePostImage(post.image_url, index)}
                          alt={post.title || 'IMG-BLOG'}
                          style={{ width: '100%', height: '240px', objectFit: 'cover' }}
                        />
                      </Link>

                      {post.published_at && (
                        <div className="time-blog">
                          {formatBlogDate(post.published_at, lang)}
                        </div>
                      )}
                    </div>

                    <div className="wrap-text-blo1 p-t-35">
                      <Link to={postLink}>
                        <h4
                          className="txt5 color0-hov trans-0-4 m-b-13"
                          style={{
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                            lineHeight: '1.4',
                          }}
                        >
                          {post.title}
                        </h4>
                      </Link>

                      <p
                        className="m-b-20"
                        style={{
                          display: '-webkit-box',
                          WebkitLineClamp: 3,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                          minHeight: '66px',
                        }}
                      >
                        {post.excerpt || ''}
                      </p>

                      <Link to={postLink} className="txt4">
                        {t('common.readMore')}
                        <i
                          className="fa fa-long-arrow-right m-l-10"
                          aria-hidden="true"
                        ></i>
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
};

export default BlogSection;
