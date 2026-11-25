// src/admin/components/Spinner.jsx
export default function Spinner({ text = 'Đang tải...' }) {
  return (
    <div className="adm-loading" role="status">
      <div className="adm-spinner" aria-hidden="true" />
      <span>{text}</span>
    </div>
  );
}
