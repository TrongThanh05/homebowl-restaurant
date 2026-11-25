// src/utils/authRoles.js

export const ADMIN_ROLES = Object.freeze(['ADMIN', 'MANAGER', 'WAITER', 'CHEF', 'CASHIER']);
export const CUSTOMER_ROLE = 'CUSTOMER';
export const VALID_ROLES = Object.freeze([...ADMIN_ROLES, CUSTOMER_ROLE]);

export function isAdminRole(roleName) {
  return ADMIN_ROLES.includes(roleName);
}

export function isCustomerRole(roleName) {
  return roleName === CUSTOMER_ROLE;
}

export function isValidRole(roleName) {
  return VALID_ROLES.includes(roleName);
}
