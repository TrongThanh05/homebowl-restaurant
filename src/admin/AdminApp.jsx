// src/admin/AdminApp.jsx
// Router cho toàn bộ khu vực /admin

import './styles/admin.css';
import { Routes, Route, Navigate } from 'react-router-dom';
import AdminLayout from './components/AdminLayout.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import TablesPage from './pages/TablesPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import ReservationsPage from './pages/ReservationsPage.jsx';
import PaymentsPage from './pages/PaymentsPage.jsx';
import MenuCategoriesPage from './pages/MenuCategoriesPage.jsx';
import MenuItemsPage from './pages/MenuItemsPage.jsx';
import EmployeesPage from './pages/EmployeesPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';

export default function AdminApp() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="tables" element={<TablesPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="reservations" element={<ReservationsPage />} />
        <Route path="payments" element={<PaymentsPage />} />
        <Route path="menu-categories" element={<MenuCategoriesPage />} />
        <Route path="menu-items" element={<MenuItemsPage />} />
        <Route path="employees" element={<EmployeesPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="reports" element={<ReportsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}
