import { Routes, Route } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Home from './pages/Home';
import About from './pages/About';
import Menu from './pages/Menu';
import Gallery from './pages/Gallery';
import Reservation from './pages/Reservation';
import ReservationLookupPage from './pages/ReservationLookupPage';
import Blog from './pages/Blog';
import BlogDetail from './pages/BlogDetail';
import Contact from './pages/Contact';
import RestaurantArchitecture from './pages/RestaurantArchitecture';
import AdminApp from './admin/AdminApp';
import ProfilePage from './pages/ProfilePage';
import ReservationHistoryPage from './pages/ReservationHistoryPage';
import CustomerRoute from './components/common/CustomerRoute';

export default function App() {
  return (
    <Routes>
      {/* ── Khu vực quản trị ─────────────────────── */}
      <Route path="/admin/*" element={<AdminApp />} />

      {/* ── Website khách hàng ─────────────────────── */}
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/About" element={<About />} />
        <Route path="/Menu" element={<Menu />} />
        <Route path="/Gallery" element={<Gallery />} />
        <Route path="/Reservation" element={<Reservation />} />
        <Route path="/ReservationLookup" element={<ReservationLookupPage />} />
        <Route path="/Blog" element={<Blog />} />
        <Route path="/Blog/:slug" element={<BlogDetail />} />
        <Route path="/Contact" element={<Contact />} />
        <Route path="/RestaurantArchitecture" element={<RestaurantArchitecture />} />

        {/* ── Trang khách hàng (yêu cầu đăng nhập) ── */}
        <Route path="/profile" element={
          <CustomerRoute><ProfilePage /></CustomerRoute>
        } />
        <Route path="/my-reservations" element={
          <CustomerRoute><ReservationHistoryPage /></CustomerRoute>
        } />
      </Route>
    </Routes>
  );
}
