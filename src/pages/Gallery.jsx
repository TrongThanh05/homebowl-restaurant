// src/pages/Gallery.jsx
import { useState, useEffect, useCallback } from 'react';
import Lightbox from 'yet-another-react-lightbox';
import { getImage } from '../utils/images';
import {
  getGalleryCategories,
  getGalleryImages,
} from '../services/galleryService';
import { useLanguage } from '../i18n/languageContext';
import SignUpSection from '../components/common/SignUpSection';

const PAGE_SIZE = 9;

// Hàm kiểm tra danh mục "Tất cả"
const isAllCategory = (slug) =>
  !slug || slug === 'tat-ca' || slug === '*' || slug === 'all';

// Hàm phân giải đường dẫn ảnh (hỗ trợ Vite asset hash, URL đầy đủ hoặc tên file)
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

// Danh mục mặc định chuẩn theo database mới trong photo_gallery.md
const defaultCategories = [
  { filter: 'tat-ca', labelVi: 'Tất cả ảnh', labelEn: 'All Photos' },
  { filter: 'noi-that', labelVi: 'Nội thất', labelEn: 'Interior' },
  { filter: 'thuc-an', labelVi: 'Món ăn', labelEn: 'Food' },
  { filter: 'su-kien', labelVi: 'Sự kiện', labelEn: 'Events' },
  { filter: 'khach-hang', labelVi: 'Khách VIP', labelEn: 'VIP Guests' },
];

// Dữ liệu dự phòng khớp chính xác với photo_gallery.md
const fallbackGalleryItems = [
  {
    id: 13,
    title: 'Món ngon khai vị 01',
    img: 'photo-gallery-01.jpg',
    thumb: 'photo-gallery-thumb-01.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 14,
    title: 'Món ngon khai vị 02',
    img: 'photo-gallery-02.jpg',
    thumb: 'photo-gallery-thumb-02.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 15,
    title: 'Món ngon hải sản 03',
    img: 'photo-gallery-03.jpg',
    thumb: 'photo-gallery-thumb-03.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 16,
    title: 'Món nướng đặc sắc 04',
    img: 'photo-gallery-04.jpg',
    thumb: 'photo-gallery-thumb-04.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 17,
    title: 'Ẩm thực truyền thống 05',
    img: 'photo-gallery-05.jpg',
    thumb: 'photo-gallery-thumb-05.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 18,
    title: 'Bàn tiệc gia đình 06',
    img: 'photo-gallery-06.jpg',
    thumb: 'photo-gallery-thumb-06.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 19,
    title: 'Đồ uống & Tráng miệng 07',
    img: 'photo-gallery-07.jpg',
    thumb: 'photo-gallery-thumb-07.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 20,
    title: 'Đặc sản đầu bếp 08',
    img: 'photo-gallery-08.jpg',
    thumb: 'photo-gallery-thumb-08.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 21,
    title: 'Món tráng miệng thanh mát 09',
    img: 'photo-gallery-09.jpg',
    thumb: 'photo-gallery-thumb-09.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 22,
    title: 'Tiệc tối cùng khách VIP',
    img: 'photo-gallery-13.jpg',
    thumb: 'photo-gallery-thumb-13.jpg',
    categories: ['su-kien', 'khach-hang'],
  },
  {
    id: 23,
    title: 'Gỏi cuốn tôm thịt',
    img: 'photo-gallery-14.jpg',
    thumb: 'photo-gallery-thumb-14.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 24,
    title: 'Đêm nhạc acoustic',
    img: 'photo-gallery-15.jpg',
    thumb: 'photo-gallery-thumb-15.jpg',
    categories: ['su-kien'],
  },
  {
    id: 25,
    title: 'Bò lúc lắc',
    img: 'photo-gallery-16.jpg',
    thumb: 'photo-gallery-thumb-16.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 26,
    title: 'Cá hồi áp chảo',
    img: 'photo-gallery-17.jpg',
    thumb: 'photo-gallery-thumb-17.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 27,
    title: 'Phòng VIP tầng 2',
    img: 'photo-gallery-18.jpg',
    thumb: 'photo-gallery-thumb-18.jpg',
    categories: ['noi-that', 'khach-hang'],
  },
  {
    id: 28,
    title: 'Không gian tầng 1',
    img: 'photo-gallery-19.jpg',
    thumb: 'photo-gallery-thumb-19.jpg',
    categories: ['noi-that'],
  },
  {
    id: 29,
    title: 'Khu sân vườn',
    img: 'photo-gallery-20.jpg',
    thumb: 'photo-gallery-thumb-20.jpg',
    categories: ['noi-that'],
  },
  {
    id: 30,
    title: 'Tiệc sinh nhật ấm cúng',
    img: 'photo-gallery-21.jpg',
    thumb: 'photo-gallery-thumb-21.jpg',
    categories: ['su-kien'],
  },
  {
    id: 34,
    title: 'Gặp gỡ đối tác VIP',
    img: 'photo-gallery-10.jpg',
    thumb: 'photo-gallery-thumb-10.jpg',
    categories: ['su-kien', 'khach-hang'],
  },
  {
    id: 35,
    title: 'Món ăn mùa lễ hội',
    img: 'photo-gallery-11.jpg',
    thumb: 'photo-gallery-thumb-11.jpg',
    categories: ['thuc-an'],
  },
  {
    id: 36,
    title: 'Sự kiện kỷ niệm nhà hàng',
    img: 'photo-gallery-12.jpg',
    thumb: 'photo-gallery-thumb-12.jpg',
    categories: ['su-kien'],
  },
];

export default function Gallery() {
  const { t, lang } = useLanguage();
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [activeFilter, setActiveFilter] = useState('tat-ca');
  const [activePage, setActivePage] = useState(1);
  const [lightboxIndex, setLightboxIndex] = useState(-1);
  const [loading, setLoading] = useState(false);

  // Áp dụng dữ liệu dự phòng khi API chưa sẵn sàng
  const applyFallback = useCallback((currentFilter) => {
    if (isAllCategory(currentFilter)) {
      setItems(fallbackGalleryItems);
    } else {
      const filtered = fallbackGalleryItems.filter((item) =>
        item.categories.includes(currentFilter),
      );
      setItems(filtered);
    }
  }, []);

  // 1. Tải danh mục gallery từ API khi ngôn ngữ thay đổi
  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();

    getGalleryCategories({ lang, signal: controller.signal })
      .then((data) => {
        if (!isMounted) return;
        if (Array.isArray(data) && data.length > 0) {
          setCategories(
            data.map((cat) => ({
              filter: cat.slug,
              label: cat.name,
            })),
          );
        } else {
          setCategories(
            defaultCategories.map((c) => ({
              filter: c.filter,
              label: lang === 'en' ? c.labelEn : c.labelVi,
            })),
          );
        }
      })
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          console.warn('Lỗi khi tải danh mục gallery:', err);
        }
        setCategories(
          defaultCategories.map((c) => ({
            filter: c.filter,
            label: lang === 'en' ? c.labelEn : c.labelVi,
          })),
        );
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [lang]);

  // 2. Tải danh sách ảnh từ API mỗi khi người dùng chọn category hoặc đổi ngôn ngữ
  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    setLoading(true);

    const categoryParam = isAllCategory(activeFilter)
      ? undefined
      : activeFilter;

    getGalleryImages({
      lang,
      category: categoryParam,
      signal: controller.signal,
    })
      .then((data) => {
        if (!isMounted) return;
        const list = Array.isArray(data) ? data : data?.items || [];
        if (list.length > 0) {
          // Lọc an toàn ở phía client nếu backend trả về danh sách chưa lọc
          const filtered = isAllCategory(activeFilter)
            ? list
            : list.filter((item) => {
                const itemCats = item.categories || [];
                return (
                  itemCats.includes(activeFilter) ||
                  (activeFilter === 'thuc-an' && itemCats.includes('food')) ||
                  (activeFilter === 'noi-that' &&
                    itemCats.includes('interior')) ||
                  (activeFilter === 'su-kien' && itemCats.includes('events')) ||
                  (activeFilter === 'khach-hang' && itemCats.includes('guests'))
                );
              });

          setItems(
            filtered.map((item) => ({
              id: item.id,
              title: item.title,
              img: item.image_url || item.thumb_url,
              thumb: item.thumb_url || item.image_url,
              categories: item.categories || [],
            })),
          );
        } else {
          applyFallback(activeFilter);
        }
      })
      .catch((err) => {
        if (err.name !== 'CanceledError' && err.name !== 'AbortError') {
          console.warn('Lỗi khi tải ảnh gallery từ API:', err);
          applyFallback(activeFilter);
        }
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [activeFilter, lang, applyFallback]);

  // 3. Phân trang: Format chuẩn 9 ảnh / 1 trang
  const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const startIndex = (activePage - 1) * PAGE_SIZE;
  const pagedItems = items.slice(startIndex, startIndex + PAGE_SIZE);

  // Tạo mảng danh sách số trang
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1);

  // Xử lý khi click vào từng category: fetch data mới và reset về trang 1
  const handleCategoryClick = (filter) => {
    setActiveFilter(filter);
    setActivePage(1);
  };

  // Danh sách ảnh cho Lightbox
  const lightboxSlides = pagedItems.map((item) => ({
    src: resolveImageUrl(item.img),
    title: item.title,
  }));

  const currentCategories =
    categories.length > 0
      ? categories
      : defaultCategories.map((c) => ({
          filter: c.filter,
          label: lang === 'en' ? c.labelEn : c.labelVi,
        }));

  return (
    <>
      {/* Title Page */}
      <section
        className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-30 p-r-30"
        style={{ backgroundImage: `url(${getImage('bg-title-page-02.jpg')})` }}
      >
        <h2 className="tit6 t-center">{t('gallery.pageTitle')}</h2>
      </section>

      {/* Gallery Section */}
      <div className="section-gallery p-t-118 p-b-100">
        {/* Category Filters (Khớp với gallery_categories trong database) */}
        <div className="wrap-label-gallery filter-tope-group size27 flex-w flex-sb-m m-l-r-auto flex-col-c-sm p-l-15 p-r-15 m-b-60">
          {currentCategories.map((cat, idx) => (
            <button
              key={idx}
              type="button"
              className={`label-gallery txt26 trans-0-4 border-0 ${
                activeFilter === cat.filter ? 'is-actived' : ''
              }`}
              onClick={() => handleCategoryClick(cat.filter)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Gallery Grid (Hiển thị 9 ảnh của trang hiện tại) */}
        <div className="wrap-gallery isotope-grid flex-w p-l-25 p-r-25">
          {pagedItems.length > 0 ? (
            pagedItems.map((item, index) => (
              <div
                key={item.id || index}
                className={`item-gallery isotope-item bo-rad-10 hov-img-zoom ${item.categories.join(
                  ' ',
                )}`}
              >
                <img
                  src={resolveImageUrl(item.thumb || item.img)}
                  alt={item.title || 'IMG-GALLERY'}
                />

                <div className="overlay-item-gallery trans-0-4 flex-c-m">
                  <button
                    type="button"
                    className="btn-show-gallery flex-c-m fa fa-search border-0"
                    onClick={() => setLightboxIndex(index)}
                    aria-label={t('common.viewPhoto')}
                  ></button>
                </div>
              </div>
            ))
          ) : (
            <div className="w-full t-center p-t-30 p-b-30">
              <span className="txt14">
                {loading ? t('common.loading') : t('common.empty')}
              </span>
            </div>
          )}
        </div>

        {/* Pagination: Giữ nguyên format phân trang với 9 ảnh 1 trang */}
        <div className="pagination flex-c-m flex-w p-l-15 p-r-15 m-t-24 m-b-50">
          {pageNumbers.map((page) => (
            <button
              key={page}
              type="button"
              className={`item-pagination flex-c-m trans-0-4 border-0 ${
                activePage === page ? 'active-pagination' : ''
              }`}
              onClick={() => setActivePage(page)}
            >
              {page}
            </button>
          ))}
        </div>
      </div>

      {/* Sign up */}
      <SignUpSection />

      {/* Lightbox Modal */}
      <Lightbox
        open={lightboxIndex >= 0}
        index={lightboxIndex}
        close={() => setLightboxIndex(-1)}
        slides={lightboxSlides}
      />
    </>
  );
}
