// src/admin/AdminApp.jsx
// Router cho toàn bộ khu vực /admin kèm phân quyền hiển thị theo role

import './styles/admin.css';
import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import { ALL_STAFF_ROLES, getDefaultAdminRoute } from './constants/navigation.js';
import AdminLayout from './components/AdminLayout.jsx';
import RoleGuard from './components/RoleGuard.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import TablesPage from './pages/TablesPage.jsx';
import OrdersPage from './pages/OrdersPage.jsx';
import OrderDetailPage from './pages/OrderDetailPage.jsx';
import KitchenPage from './pages/KitchenPage.jsx';
import ReservationsPage from './pages/ReservationsPage.jsx';
import PaymentsPage from './pages/PaymentsPage.jsx';
import MenuCategoriesPage from './pages/MenuCategoriesPage.jsx';
import MenuItemsPage from './pages/MenuItemsPage.jsx';
import EmployeesPage from './pages/EmployeesPage.jsx';
import UsersPage from './pages/UsersPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import InventoryPage from './pages/InventoryPage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import CmsPage from './pages/CmsPage.jsx';
import FacilityLayoutPage from './pages/FacilityLayoutPage.jsx';
import ProfilePage from './pages/ProfilePage.jsx';

function AdminIndexRoute() {
  const { user } = useAuth();
  const roleName = user?.roleName;
  if (roleName && roleName !== 'ADMIN' && roleName !== 'MANAGER') {
    return <Navigate to={getDefaultAdminRoute(roleName)} replace />;
  }
  return (
    <RoleGuard roles={['ADMIN', 'MANAGER']}>
      <DashboardPage />
    </RoleGuard>
  );
}

export default function AdminApp() {
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<AdminIndexRoute />} />
        <Route
          path="orders"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER', 'WAITER', 'CASHIER']}>
              <OrdersPage />
            </RoleGuard>
          }
        />
        <Route
          path="orders/:id"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER', 'WAITER', 'CASHIER']}>
              <OrderDetailPage />
            </RoleGuard>
          }
        />
        <Route
          path="kitchen"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER', 'CHEF']}>
              <KitchenPage />
            </RoleGuard>
          }
        />
        <Route
          path="tables"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER', 'WAITER', 'CASHIER']}>
              <TablesPage />
            </RoleGuard>
          }
        />
        <Route
          path="reservations"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER', 'WAITER']}>
              <ReservationsPage />
            </RoleGuard>
          }
        />
        <Route
          path="payments"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER', 'CASHIER']}>
              <PaymentsPage />
            </RoleGuard>
          }
        />
        <Route
          path="menu-categories"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER']}>
              <MenuCategoriesPage />
            </RoleGuard>
          }
        />
        <Route
          path="menu-items"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER']}>
              <MenuItemsPage />
            </RoleGuard>
          }
        />
        <Route
          path="inventory"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER', 'CHEF']}>
              <InventoryPage />
            </RoleGuard>
          }
        />
        <Route
          path="customers"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER']}>
              <CustomersPage />
            </RoleGuard>
          }
        />
        <Route
          path="employees"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER']}>
              <EmployeesPage />
            </RoleGuard>
          }
        />
        <Route
          path="users"
          element={
            <RoleGuard roles={['ADMIN']}>
              <UsersPage />
            </RoleGuard>
          }
        />
        <Route
          path="cms"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER']}>
              <CmsPage />
            </RoleGuard>
          }
        />
        <Route
          path="facility-layout"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER']}>
              <FacilityLayoutPage />
            </RoleGuard>
          }
        />
        <Route
          path="reports"
          element={
            <RoleGuard roles={['ADMIN', 'MANAGER']}>
              <ReportsPage />
            </RoleGuard>
          }
        />
        <Route
          path="profile"
          element={
            <RoleGuard roles={ALL_STAFF_ROLES}>
              <ProfilePage />
            </RoleGuard>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}
