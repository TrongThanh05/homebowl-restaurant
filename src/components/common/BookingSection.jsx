// src/components/common/BookingSection.jsx
// Khối đặt bàn nhanh trên trang chủ, giữ nguyên bố cục cũ và dùng chung ReservationForm + API

import { useLanguage } from '../../i18n/languageContext';
import { getImage } from '../../utils/images';
import ReservationForm from '../reservation/ReservationForm.jsx';

const BookingSection = () => {
  const { t } = useLanguage();

  return (
    <section className="section-booking bg1-pattern p-t-100 p-b-110">
      <div className="container">
        <div className="row">
          <div className="col-lg-6 p-b-30">
            <div className="t-center">
              <span className="tit2 t-center">{t('booking.subtitle')}</span>

              <h3 className="tit3 t-center m-b-35 m-t-2">{t('booking.title')}</h3>
            </div>

            <ReservationForm mode="compact" idPrefix="home-booking" />
          </div>

          <div className="col-lg-6 p-b-30 p-t-18">
            <div className="wrap-pic-booking size2 bo-rad-10 hov-img-zoom m-l-r-auto">
              <img src={getImage('booking-01.jpg')} alt="IMG-OUR" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default BookingSection;
