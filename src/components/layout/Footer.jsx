import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../i18n/languageContext';
import { getSiteSettings } from '../../services/settingService';
import { getGalleryImages } from '../../services/galleryService';
import { getBlogPosts } from '../../services/blogService';
import { getImage } from '../../utils/images';
import { formatDate } from '../../i18n/format';

// Hàm giải quyết đường dẫn ảnh thông minh (hỗ trợ Vite bundled asset, URL đầy đủ, hoặc đường dẫn tương đối)
function resolveImageUrl(url) {
  if (!url) return '';
  if (
    url.startsWith('http://') ||
    url.startsWith('https://') ||
    url.startsWith('data:')
  ) {
    return url;
  }
  const fileName = url.split('/').pop() || url;
  return getImage(fileName) || getImage(url) || url;
}

// Định dạng ngày hiển thị cho bài viết blog
function formatPostDate(iso, lang = 'vi') {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return formatDate(iso, lang);
  } catch {
    return '';
  }
}

// Fallback tĩnh ban đầu cho 12 ảnh gallery ở footer
const defaultFooterGallery = Array.from({ length: 12 }, (_, i) => {
  const num = String(i + 1).padStart(2, '0');
  const fullFile = `photo-gallery-${num}.jpg`;
  const thumbFile = `photo-gallery-thumb-${num}.jpg`;
  return {
    id: `default-${num}`,
    title: `Gallery ${num}`,
    full: getImage(fullFile),
    thumb: getImage(thumbFile),
    show_in_footer: true,
  };
});

// Fallback tĩnh ban đầu cho 2 bài viết blog mới nhất
const defaultLatestPosts = [
  {
    id: 'default-1',
    title: 'Nấu ăn bằng cả đam mê và những công thức đậm đà',
    slug: 'nau-an-bang-ca-dam-me',
    excerpt:
      'Hương vị món ăn được chế biến từ những nguyên liệu tươi ngon nhất mỗi ngày.',
    published_at: new Date().toISOString(),
  },
  {
    id: 'default-2',
    title: 'Không gian ấm cúng cho bữa tối sum vầy',
    slug: 'khong-gian-am-cung',
    excerpt:
      'Tận hưởng trọn vẹn từng khoảnh khắc sum họp cùng gia đình và người thân.',
    published_at: new Date().toISOString(),
  },
];

export default function Footer() {
  const { t, lang } = useLanguage();
  const [settings, setSettings] = useState({});
  const [gallery, setGallery] = useState(defaultFooterGallery);
  const [latestPosts, setLatestPosts] = useState(defaultLatestPosts);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    // 1. Lấy dữ liệu cấu hình từ bảng site_settings (kèm bản dịch theo ngôn ngữ hiện tại)
    getSiteSettings({ lang, signal: controller.signal })
      .then((data) => {
        if (
          isMounted &&
          data &&
          typeof data === 'object' &&
          Object.keys(data).length > 0
        ) {
          setSettings(data);
        }
      })
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          console.warn('Lỗi khi tải site_settings cho Footer:', err);
        }
      });

    // 2. Lấy 2 tin tức blog mới nhất từ API (sắp xếp theo published_at DESC)
    getBlogPosts({ page: 1, pageSize: 2, lang, signal: controller.signal })
      .then((data) => {
        if (!isMounted) return;
        const items = data?.items || (Array.isArray(data) ? data : []);
        if (items.length > 0) {
          setLatestPosts(items.slice(0, 2));
        }
      })
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          console.warn('Lỗi khi tải 2 tin tức mới nhất cho Footer:', err);
        }
      });

    // 3. Lấy 12 ảnh gallery có show_in_footer = true từ bảng dbo.gallery_images
    getGalleryImages({ lang, show_in_footer: true, signal: controller.signal })
      .then((data) => {
        if (!isMounted) return;
        const items = Array.isArray(data) ? data : data?.items || [];
        // Lọc các ảnh có show_in_footer = true (hoặc 1) và lấy tối đa 12 ảnh
        const filtered = items
          .filter(
            (item) =>
              item.show_in_footer === true ||
              item.show_in_footer === 1 ||
              item.show_in_footer === '1',
          )
          .slice(0, 12)
          .map((item) => ({
            id: item.id,
            title: item.title || 'GALLERY',
            full: resolveImageUrl(item.image_url),
            thumb: resolveImageUrl(item.thumb_url),
          }));

        if (filtered.length > 0) {
          setGallery(filtered);
        }
      })
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          console.warn('Lỗi khi tải gallery cho Footer:', err);
        }
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [lang]);

  // Dữ liệu hiển thị từ site_settings (có fallback mặc định)
  const address =
    settings.address ||
    (lang === 'vi'
      ? 'Tầng 8, 123 Đường Lê Lợi, Quận 1, TP. Hồ Chí Minh'
      : '8th Floor, 123 Lê Lợi Street, District 1, Ho Chi Minh City');
  const phone = settings.phone || '(+84) 28 7300 1234';
  const email = settings.email || 'lienhe@huongviet.example';
  const openingHours = settings.opening_hours || '09:30 – 23:00';
  const openingDays =
    settings.opening_days ||
    (lang === 'vi' ? 'Mở cửa mỗi ngày' : 'Open every day');

  const facebookUrl = settings.facebook_url || '#';
  const instagramUrl = settings.instagram_url || '#';
  const tripadvisorUrl = settings.tripadvisor_url || '#';

  return (
    <footer className="bg1">
      <div className="container p-t-40 p-b-70">
        <div className="row">
          {/* Cột 1: Liên hệ & Giờ mở cửa */}
          <div className="col-sm-6 col-md-4 p-t-50">
            <h4 className="txt13 m-b-33">{t('footer.contactUs')}</h4>

            <ul className="m-b-70">
              <li className="txt14 m-b-14">
                <i
                  className="fa fa-map-marker fs-16 dis-inline-block size19 m-r-2"
                  aria-hidden="true"
                ></i>
                {address}
              </li>

              <li className="txt14 m-b-14">
                <i
                  className="fa fa-phone fs-16 dis-inline-block size19 m-r-2"
                  aria-hidden="true"
                ></i>
                <a href={`tel:${phone.replace(/\s+/g, '')}`} className="txt14">
                  {phone}
                </a>
              </li>

              <li className="txt14 m-b-14">
                <i
                  className="fa fa-envelope fs-13 dis-inline-block size19 m-r-2"
                  aria-hidden="true"
                ></i>
                <a href={`mailto:${email}`} className="txt14">
                  {email}
                </a>
              </li>
            </ul>

            <h4 className="txt13 m-b-16">{t('footer.openingTimes')}</h4>

            <ul>
              <li className="txt14">{openingHours}</li>
              <li className="txt14">{openingDays}</li>
            </ul>
          </div>

          {/* Cột 2: 2 tin tức mới nhất (gọi API blog-posts) */}
          <div className="col-sm-6 col-md-4 p-t-50">
            <h4 className="txt13 m-b-33">{t('footer.latestTwitter')}</h4>

            {latestPosts.map((post, idx) => (
              <div key={post.id || idx} className={idx === 0 ? 'm-b-25' : ''}>
                <Link
                  to={`/Blog/${post.slug || ''}`}
                  className="txt14 color2 m-b-6 dis-block"
                  style={{ fontWeight: 600 }}
                >
                  <i
                    className="fa-regular fa-newspaper m-r-6"
                    aria-hidden="true"
                  ></i>
                  {post.title}
                </Link>
                <p
                  className="txt14 m-b-8"
                  style={{
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {post.excerpt || post.title}
                </p>
                <span className="txt16">
                  {formatPostDate(post.published_at || post.created_at, lang) ||
                    '21 Dec 2026'}
                </span>
              </div>
            ))}
          </div>

          {/* Cột 3: Gallery (12 ảnh có show_in_footer = true) */}
          <div className="col-sm-6 col-md-4 p-t-50">
            <h4 className="txt13 m-b-38">{t('footer.gallery')}</h4>

            <div className="wrap-gallery-footer flex-w">
              {gallery.map((item, index) => (
                <a
                  key={item.id ?? index}
                  className="item-gallery-footer wrap-pic-w"
                  href={item.full}
                  data-lightbox="gallery-footer"
                >
                  <img src={item.thumb} alt={item.title || 'GALLERY'} />
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Dưới cùng footer: Mạng xã hội & Bản quyền */}
      <div className="end-footer bg2">
        <div className="container">
          <div className="flex-sb-m flex-w p-t-22 p-b-22">
            <div className="p-t-5 p-b-5">
              <a
                href={facebookUrl}
                className="fs-15 c-white"
                target={facebookUrl !== '#' ? '_blank' : undefined}
                rel="noopener noreferrer"
                aria-label="Facebook"
              >
                <i className="fab fa-facebook-f m-l-12" aria-hidden="true"></i>
              </a>
              <a
                href={instagramUrl}
                className="fs-15 c-white"
                target={instagramUrl !== '#' ? '_blank' : undefined}
                rel="noopener noreferrer"
                aria-label="Instagram"
              >
                <i
                  className="fa-brands fa-instagram m-l-12"
                  aria-hidden="true"
                ></i>
              </a>
            </div>

            <div className="txt17 p-r-20 p-t-5 p-b-5">
              {t('footer.copyright', { year: new Date().getFullYear() })} | This
              template is made with <i className="fa fa-heart"></i> by{' '}
              <a
                href="https://colorlib.com"
                target="_blank"
                rel="noopener noreferrer"
              >
                Colorlib
              </a>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
