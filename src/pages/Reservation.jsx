// src/pages/Reservation.jsx
// Trang đặt bàn trực tuyến: giữ nguyên format giao diện cũ, kết nối ReservationForm + sơ đồ bàn theo thời gian thực

import { getImage } from '../utils/images';
import { useLanguage } from '../i18n/languageContext';
import ReservationForm from '../components/reservation/ReservationForm.jsx';

export default function Reservation() {
  const { t } = useLanguage();

  return (
    <>
      {/* Title Page */}
      <section
        className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-15 p-r-15"
        style={{ backgroundImage: `url(${getImage('bg-title-page-02.jpg')})` }}
      >
        <h2 className="tit6 t-center">{t('nav.reservation')}</h2>
      </section>

      {/* Reservation Section */}
      <section className="section-reservation bg1-pattern p-t-100 p-b-113">
        <div className="container">
          <div className="row">
            <div className="col-lg-12 p-b-30">
              <div className="t-center">
                <span className="tit2 t-center">{t('booking.subtitle')}</span>

                <h3 className="tit3 t-center m-b-35 m-t-2">
                  {t('booking.title')}
                </h3>
              </div>

              <ReservationForm mode="full" idPrefix="resv-page" />
            </div>
          </div>

          <div className="info-reservation flex-w p-t-80">
            <div className="size23 w-full-md p-t-40 p-r-30 p-r-0-md">
              <h4 className="txt5 m-b-18">{t('booking.reserveByPhone')}</h4>

              <p className="size25">{t('booking.reserveByPhone.detail')}</p>
            </div>

            <div className="size24 w-full-md p-t-40">
              <h4 className="txt5 m-b-18">{t('booking.eventBooking')}</h4>

              <p className="size26">{t('booking.eventBooking.detail')}</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
