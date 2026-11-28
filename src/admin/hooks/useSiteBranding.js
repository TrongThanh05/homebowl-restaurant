// src/admin/hooks/useSiteBranding.js
// Tải tên nhà hàng và logo từ API /api/settings (bảng site_settings)

import { useEffect, useState } from 'react';
import adminApi from '../services/adminApi.js';

const DEFAULT_BRANDING = {
  name: 'HomeBowl',
  subtitle: 'Restaurant Admin',
  logoUrl: '',
};

export function useSiteBranding(lang = 'vi') {
  const [branding, setBranding] = useState(DEFAULT_BRANDING);

  useEffect(() => {
    let active = true;
    adminApi
      .get('/settings', { params: { lang } })
      .then((res) => {
        if (!active) return;
        const map = res.data?.data;
        if (!map || typeof map !== 'object') return;

        const name =
          map.restaurant_name ||
          map.site_name ||
          map.brand_name ||
          DEFAULT_BRANDING.name;
        const subtitle =
          map.restaurant_tagline ||
          map.site_tagline ||
          DEFAULT_BRANDING.subtitle;
        const logoUrl = map.logo_url || map.site_logo || '';

        setBranding({ name, subtitle, logoUrl });
      })
      .catch(() => {
        // Giữ fallback mặc định nếu API settings không sẵn sàng
      });

    return () => {
      active = false;
    };
  }, [lang]);

  return branding;
}

export default useSiteBranding;
