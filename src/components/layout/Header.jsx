// src/components/layout/Header.jsx
import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../i18n/languageContext';
import { useAuth } from '../../context/useAuth';
import { isAdminRole } from '../../utils/authRoles';
import LanguageSelect from '../../i18n/LanguageSelect';
import CustomerLoginModal from '../../components/common/CustomerLoginModal';
import logo from '../../assets/images/icons/logo.png';
import logo2 from '../../assets/images/icons/logo2.png';

const links = [
  { to: '/', labelKey: 'nav.home' },
  { to: '/Menu', labelKey: 'nav.menu' },
  { to: '/Reservation', labelKey: 'nav.reservation' },
  { to: '/Gallery', labelKey: 'nav.gallery' },
  { to: '/About', labelKey: 'nav.about' },
  { to: '/Blog', labelKey: 'nav.blog' },
  { to: '/Contact', labelKey: 'nav.contact' },
  { to: '/RestaurantArchitecture', labelKey: 'nav.architecture' },
];

const DEFAULT_AVATAR = '/images/default-avatar.svg';

const Header = ({ onOpenSidebar }) => {
  const { t } = useLanguage();
  const {
    user,
    loading,
    signOut,
    isLoginModalOpen,
    loginReturnTo,
    openLoginModal,
    closeLoginModal,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [hasBackground, setHasBackground] = useState(false);
  const [dropdownPath, setDropdownPath] = useState(null);
  const dropdownOpen = dropdownPath === location.pathname;
  const dropdownRef = useRef(null);

  // Scroll-based header background
  useEffect(() => {
    const handleScroll = () => {
      const slider = document.querySelector('.section-slide');
      let threshold;
      if (slider) {
        threshold = slider.offsetTop + slider.offsetHeight - 90;
      } else {
        const titlePage = document.querySelector('.bg-title-page');
        threshold = titlePage
          ? titlePage.offsetTop + titlePage.offsetHeight - 90
          : 100;
      }
      const y = window.pageYOffset || document.documentElement.scrollTop;
      setHasBackground(y >= threshold);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [location.pathname]);

  // Đóng dropdown khi click ra ngoài
  useEffect(() => {
    if (!dropdownOpen) return;
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownPath(null);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [dropdownOpen]);

  // Tự mở modal đăng nhập khi được chuyển hướng từ route bảo vệ (vd: /admin/*)
  useEffect(() => {
    if (location.state?.openLogin) {
      openLoginModal(location.state.returnTo || null);
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location.state, location.pathname, location.search, openLoginModal, navigate]);

  const handleLogout = useCallback(() => {
    setDropdownPath(null);
    signOut();
    navigate('/');
  }, [signOut, navigate]);

  const avatarSrc = user?.avatar || DEFAULT_AVATAR;
  const isAdmin = isAdminRole(user?.roleName);

  return (
    <>
      <header className={hasBackground ? 'header-fixed' : ''}>
        <div
          className={`wrap-menu-header ${hasBackground ? '' : 'gradient1'} trans-0-4`}
        >
          <div className="container h-full">
            <div className="wrap_header trans-0-3 flex-nowrap">
              {/* Logo */}
              <div className="logo flex-shrink-0">
                <Link to="/" className="logo">
                  <img
                    src={hasBackground ? logo2 : logo}
                    alt="IMG-LOGO"
                    className="trans-0-3"
                  />
                </Link>
              </div>

              {/* Nav */}
              <div className="wrap_menu">
                <nav className="menu">
                  <ul className="main_menu">
                    {links.map(({ to, labelKey }) => (
                      <li key={to}>
                        <NavLink to={to} end={to === '/'}>
                          {t(labelKey)}
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </nav>
              </div>

              {/* Social + Language + Avatar/Login */}
              <div className="social flex-l-m flex-shrink-0">
                <a
                  href="https://www.facebook.com/ngtrthanh05"
                  className="fs-15 c-white"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                >
                  <i className="fab fa-facebook-f m-l-12" aria-hidden="true" />
                </a>
                <a
                  href="https://www.instagram.com/ngtr_thanhf/"
                  className="fs-15 c-white"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                >
                  <i
                    className="fa-brands fa-instagram m-l-12"
                    aria-hidden="true"
                  />
                </a>

                <LanguageSelect className="m-l-14" short={true} />

                {/* Avatar / Login button — hiển thị sau khi context khởi tạo xong */}
                {!loading &&
                  (user ? (
                    /* ── Đã đăng nhập ── */
                    <div className="cust-avatar-wrap m-l-14" ref={dropdownRef}>
                      <button
                        type="button"
                        className="cust-avatar-btn trans-0-3"
                        onClick={() =>
                          setDropdownPath((prev) =>
                            prev === location.pathname ? null : location.pathname,
                          )
                        }
                        aria-haspopup="true"
                        aria-expanded={dropdownOpen}
                        aria-label={t('customer.myAccount')}
                      >
                        <img
                          src={avatarSrc}
                          alt={user.full_name || user.email}
                          className="cust-avatar-img"
                          onError={(e) => {
                            e.currentTarget.src = DEFAULT_AVATAR;
                          }}
                        />
                      </button>

                      {dropdownOpen && (
                        <ul className="cust-dropdown" role="menu">
                          {isAdmin ? (
                            <li role="none">
                              <Link
                                to="/admin"
                                className="cust-dropdown-item"
                                role="menuitem"
                                onClick={() => setDropdownPath(null)}
                              >
                                <i
                                  className="fa fa-tachometer-alt m-r-8"
                                  aria-hidden="true"
                                />
                                {t('auth.adminPanel')}
                              </Link>
                            </li>
                          ) : (
                            <>
                              <li role="none">
                                <Link
                                  to="/profile"
                                  className="cust-dropdown-item"
                                  role="menuitem"
                                  onClick={() => setDropdownPath(null)}
                                >
                                  <i
                                    className="fa fa-user m-r-8"
                                    aria-hidden="true"
                                  />
                                  {t('customer.profile')}
                                </Link>
                              </li>
                              <li role="none">
                                <Link
                                  to="/my-reservations"
                                  className="cust-dropdown-item"
                                  role="menuitem"
                                  onClick={() => setDropdownPath(null)}
                                >
                                  <i
                                    className="fa fa-calendar-alt m-r-8"
                                    aria-hidden="true"
                                  />
                                  {t('customer.myReservations')}
                                </Link>
                              </li>
                            </>
                          )}
                          <li role="none" className="cust-dropdown-divider" />
                          <li role="none">
                            <button
                              type="button"
                              className="cust-dropdown-item cust-dropdown-logout"
                              role="menuitem"
                              onClick={handleLogout}
                            >
                              <i
                                className="fa fa-sign-out-alt m-r-8"
                                aria-hidden="true"
                              />
                              {t('customer.logout')}
                            </button>
                          </li>
                        </ul>
                      )}
                    </div>
                  ) : (
                    /* ── Chưa đăng nhập ── */
                    <button
                      type="button"
                      className="cust-login-btn m-l-14 trans-0-4"
                      onClick={() => openLoginModal(null)}
                      aria-label={t('customer.loginTitle')}
                    >
                      <i
                        className="fa fa-user-circle fs-20"
                        aria-hidden="true"
                      />
                    </button>
                  ))}

                {/* Hamburger sidebar */}
                <button
                  type="button"
                  className="btn-show-sidebar m-l-18 trans-0-4"
                  onClick={onOpenSidebar}
                  aria-label={t('common.openSidebar')}
                />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Modal đăng nhập dùng chung */}
      <CustomerLoginModal
        isOpen={isLoginModalOpen}
        onClose={closeLoginModal}
        returnTo={loginReturnTo}
      />
    </>
  );
};

export default Header;
