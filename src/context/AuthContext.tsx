import React, { createContext, useContext, useState, useEffect } from 'react';
import { CustomerUser, StaffUser, StaffRole, DeliveryAgent, AdminRole } from '../types';
import { api, setAdminAuthToken, setCustomerAuthToken } from '../services/api';

interface AdminUserInfo {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
}

interface AuthContextType {
  customer: CustomerUser | null;
  staffUser: StaffUser | null;
  staffRole: StaffRole | null;
  activeAgent: DeliveryAgent | null;
  isLoading: boolean;
  isAdminAuthenticated: boolean;
  adminRoleType: 'superadmin' | 'admin' | null;
  adminUser: AdminUserInfo | null;
  loginCustomerWithPhone: (phone: string, name?: string) => Promise<CustomerUser>;
  logoutCustomer: () => void;
  loginStaff: (email: string, password: string) => Promise<void>;
  authenticateAdmin: (roleType: 'superadmin' | 'admin', password: string, email?: string) => Promise<void>;
  setupInitialAdmin: (superAdminPassword: string, adminPassword: string) => Promise<void>;
  logoutStaff: () => void;
  logoutAdmin: () => Promise<void>;
  updateAdminRole: (role: AdminRole) => void;
  setDemoAdmin: (role: AdminRole) => void;
  selectDeliveryAgent: (agent: DeliveryAgent | null) => void;
  hasPermission: (module: keyof StaffRole['permissions'], action: string) => boolean;
  refreshCustomer: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [customer, setCustomer] = useState<CustomerUser | null>(null);
  const [staffUser, setStaffUser] = useState<StaffUser | null>(null);
  const [staffRole, setStaffRole] = useState<StaffRole | null>(null);
  const [adminRoleType, setAdminRoleType] = useState<'superadmin' | 'admin' | null>(null);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState<boolean>(false);
  const [activeAgent, setActiveAgent] = useState<DeliveryAgent | null>(null);
  const [adminRoleState, setAdminRoleState] = useState<AdminRole>('catalog_manager');
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const adminUser: AdminUserInfo | null = isAdminAuthenticated && staffUser
    ? {
        id: staffUser.id,
        name: staffUser.name,
        email: staffUser.email,
        role: adminRoleState,
      }
    : null;

  useEffect(() => {
    const initAuth = async () => {
      try {
        const savedPhone = localStorage.getItem('suzit_customer_phone') || localStorage.getItem('apex_customer_phone');
        if (savedPhone) {
          try {
            const res = await api.phoneLogin(savedPhone);
            if (res.customer) setCustomer(res.customer);
          } catch (e) {
            console.error('Failed to restore customer', e);
          }
        }
        try {
          const statusRes = await api.getAdminAuthStatus();
          if (statusRes?.authenticated && statusRes.session) {
            const fallbackUser: StaffUser = statusRes.user || {
              id: statusRes.session.userId,
              name: statusRes.session.name,
              email: statusRes.session.email,
              phone: '',
              roleId: statusRes.session.roleId,
              roleName: statusRes.session.roleType === 'superadmin' ? 'Super Admin' : 'Admin',
              isActive: true,
              twoFactorEnabled: false,
              createdAt: new Date().toISOString(),
            };
            const fallbackRole: StaffRole = statusRes.role || {
              id: statusRes.session.roleId,
              name: statusRes.session.roleType === 'superadmin' ? 'Super Admin' : 'Admin',
              description: 'Persisted Admin Session',
              isSystem: true,
              permissions: {
                products: { view: true, create: true, edit: true, delete: true, publish: true, price: true, inventory: true, seo: true },
                orders: { view: true, edit: true, status: true, return: true, refund: true },
                customers: { view: true, edit: true, suspend: statusRes.session.roleType === 'superadmin' },
                cms: { homepage: true, banner: true, pages: true, blog: true, media: true },
                seo: { metadata: true, redirect: true, sitemap: true, schema: true },
                courier: { shipment: true, tracking: true, agent: true },
                rewards: { rules: true, points: true, gifts: true },
                support: { chat: true, tickets: true },
                settings: {
                  shipping: true,
                  payment: statusRes.session.roleType === 'superadmin',
                  api: true,
                  security: statusRes.session.roleType === 'superadmin',
                },
                staff: {
                  moderators: statusRes.session.roleType === 'superadmin',
                  roles: statusRes.session.roleType === 'superadmin',
                  permissions: statusRes.session.roleType === 'superadmin',
                },
              },
            };
            setStaffUser(fallbackUser);
            setStaffRole(fallbackRole);
            setAdminRoleType(statusRes.session.roleType);
            setAdminRoleState(statusRes.session.roleType === 'superadmin' ? 'super_admin' : 'catalog_manager');
            setIsAdminAuthenticated(true);
          }
        } catch {
          // ignore status check error on storefront
        }
      } finally {
        setIsLoading(false);
      }
    };

    initAuth();
  }, []);

  const loginCustomerWithPhone = async (phone: string, name?: string): Promise<CustomerUser> => {
    const res = await api.phoneLogin(phone, name);
    if (res.token) setCustomerAuthToken(res.token);
    setCustomer(res.customer);
    localStorage.setItem('suzit_customer_phone', res.customer.phone);
    return res.customer;
  };

  const logoutCustomer = () => {
    setCustomerAuthToken(null);
    setCustomer(null);
    localStorage.removeItem('suzit_customer_phone');
    localStorage.removeItem('apex_customer_phone');
  };

  const applyAuthenticatedAdmin = (res: {
    token: string;
    roleType: 'superadmin' | 'admin';
    user: StaffUser;
    role: StaffRole;
  }) => {
    setAdminAuthToken(res.token);
    setStaffUser(res.user);
    setStaffRole(res.role);
    setAdminRoleType(res.roleType);
    setAdminRoleState(res.roleType === 'superadmin' ? 'super_admin' : 'catalog_manager');
    setIsAdminAuthenticated(true);
  };

  const authenticateAdmin = async (roleType: 'superadmin' | 'admin', password: string, email?: string) => {
    const res = await api.adminLoginWithPassword({ roleType, password, email });
    applyAuthenticatedAdmin(res);
  };

  const setupInitialAdmin = async (superAdminPassword: string, adminPassword: string) => {
    const res = await api.setupAdminPasswords(superAdminPassword, adminPassword);
    applyAuthenticatedAdmin(res);
  };

  const loginStaff = async (email: string, password: string) => {
    const res = await api.staffLogin(email, password);
    applyAuthenticatedAdmin(res);
  };

  const logoutStaff = () => {
    setAdminAuthToken(null);
    setStaffUser(null);
    setStaffRole(null);
    setAdminRoleType(null);
    setIsAdminAuthenticated(false);
    localStorage.removeItem('suzit_staff_email');
    localStorage.removeItem('apex_staff_email');
  };

  const logoutAdmin = async () => {
    try {
      await api.adminLogout();
    } catch {
      // ignore network error on logout
    } finally {
      logoutStaff();
    }
  };

  const updateAdminRole = (role: AdminRole) => {
    if (!isAdminAuthenticated) return;
    setAdminRoleState(role);
  };

  const setDemoAdmin = (role: AdminRole) => {
    if (!isAdminAuthenticated) return;
    setAdminRoleState(role);
  };

  const selectDeliveryAgent = (agent: DeliveryAgent | null) => {
    setActiveAgent(agent);
  };

  const refreshCustomer = async () => {
    if (!customer?.phone) return;
    try {
      const res = await api.getCustomer(customer.phone);
      if (res.customer) setCustomer(res.customer);
    } catch (e) {
      console.error('Failed to refresh customer', e);
    }
  };

  const hasPermission = (module: keyof StaffRole['permissions'], action: string): boolean => {
    if (!isAdminAuthenticated || !staffRole) return false;
    if (adminRoleType === 'superadmin' || staffRole.id === 'role-super-admin' || staffRole.id === 'role-superadmin') {
      return true;
    }
    const mod = staffRole.permissions[module] as Record<string, boolean> | undefined;
    if (!mod) return false;
    return Boolean(mod[action]);
  };

  return (
    <AuthContext.Provider
      value={{
        customer,
        staffUser,
        staffRole,
        activeAgent,
        isLoading,
        isAdminAuthenticated,
        adminRoleType,
        adminUser,
        loginCustomerWithPhone,
        logoutCustomer,
        loginStaff,
        authenticateAdmin,
        setupInitialAdmin,
        logoutStaff,
        logoutAdmin,
        updateAdminRole,
        setDemoAdmin,
        selectDeliveryAgent,
        hasPermission,
        refreshCustomer,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

