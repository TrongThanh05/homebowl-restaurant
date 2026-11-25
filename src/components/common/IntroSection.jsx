import { useLanguage } from '../../i18n/languageContext';
import { getImage } from '../../utils/images';
import { Link } from 'react-router-dom';

const IntroSection = () => {
  const { t } = useLanguage();
  return (
    <section className="section-intro">
      <div
        className="header-intro parallax100 t-center p-t-135 p-b-158"
        style={{ backgroundImage: `url(${getImage('bg-intro-01.jpg')})` }}
      >
        <span className="tit2 p-l-15 p-r-15">{t('common.discover')}</span>

        <h3 className="tit4 t-center p-l-15 p-r-15 p-t-3">Pato Place</h3>
      </div>

      <div className="content-intro bg-white p-t-77 p-b-133">
        <div className="container">
          <div className="row">
            <div className="col-md-4 p-t-30">
              <div className="blo1">
                <div className="wrap-pic-blo1 bo-rad-10 hov-img-zoom">
                  <Link to="/Gallery">
                    <img src={getImage('intro-01.jpg')} alt="IMG-INTRO" />{' '}
                  </Link>
                </div>

                <div className="wrap-text-blo1 p-t-35">
                  <Link to="/Gallery">
                    <h4 className="txt5 color0-hov trans-0-4 m-b-13">
                      {t('intro.romantic.title')}
                    </h4>
                  </Link>

                  <p className="m-b-20">{t('intro.romantic.text')}</p>

                  <Link to="/Gallery" className="txt4">
                    {t('common.learnMore')}
                    <i
                      className="fa fa-long-arrow-right m-l-10"
                      aria-hidden="true"
                    ></i>
                  </Link>
                </div>
              </div>
            </div>

            <div className="col-md-4 p-t-30">
              <div className="blo1">
                <div className="wrap-pic-blo1 bo-rad-10 hov-img-zoom">
                  <Link to="/Menu">
                    <img src={getImage('intro-02.jpg')} alt="IMG-INTRO" />
                  </Link>
                </div>

                <div className="wrap-text-blo1 p-t-35">
                  <Link to="/Menu">
                    <h4 className="txt5 color0-hov trans-0-4 m-b-13">
                      {t('intro.food.title')}
                    </h4>
                  </Link>

                  <p className="m-b-20">{t('intro.food.text')}</p>

                  <Link to="/Menu" className="txt4">
                    {t('common.learnMore')}
                    <i
                      className="fa fa-long-arrow-right m-l-10"
                      aria-hidden="true"
                    ></i>
                  </Link>
                </div>
              </div>
            </div>

            <div className="col-md-4 p-t-30">
              <div className="blo1">
                <div className="wrap-pic-blo1 bo-rad-10 hov-img-zoom">
                  <Link to="/Reservation">
                    <img src={getImage('intro-04.jpg')} alt="IMG-INTRO" />
                  </Link>
                </div>

                <div className="wrap-text-blo1 p-t-35">
                  <Link to="/Reservation">
                    <h4 className="txt5 color0-hov trans-0-4 m-b-13">
                      {t('intro.wine.title')}
                    </h4>
                  </Link>

                  <p className="m-b-20">{t('intro.wine.text')}</p>

                  <Link to="/Reservation" className="txt4">
                    {t('common.learnMore')}
                    <i
                      className="fa fa-long-arrow-right m-l-10"
                      aria-hidden="true"
                    ></i>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
export default IntroSection;
