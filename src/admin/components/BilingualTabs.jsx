// src/admin/components/BilingualTabs.jsx
// Khung 2 tab "Tiếng Việt / English" dùng cho form thực đơn & nội dung website

export default function BilingualTabs({
  activeTab = 'vi',
  onChange,
  viContent,
  enContent,
  viLabel = 'Tiếng Việt (Gốc)',
  enLabel = 'English (Bản dịch)',
}) {
  return (
    <div>
      <div className="adm-filter-tabs mb-3" role="tablist" aria-label="Ngôn ngữ nội dung">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'vi'}
          className={`adm-filter-tab${activeTab === 'vi' ? ' active' : ''}`}
          onClick={() => onChange('vi')}
        >
          <span aria-hidden="true">🇻🇳</span>
          {viLabel}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'en'}
          className={`adm-filter-tab${activeTab === 'en' ? ' active' : ''}`}
          onClick={() => onChange('en')}
        >
          <span aria-hidden="true">🇬🇧</span>
          {enLabel}
        </button>
      </div>

      <div role="tabpanel">
        {activeTab === 'vi' ? viContent : enContent}
      </div>
    </div>
  );
}
