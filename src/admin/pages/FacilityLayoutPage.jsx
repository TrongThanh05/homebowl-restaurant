// src/admin/pages/FacilityLayoutPage.jsx
// Admin facility layout editor (MANAGER can write; ADMIN/others view read-only)

import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/useAuth.js';
import { useRestaurantLayout } from '../../hooks/useRestaurantLayout.js';
import { saveLayoutBatch } from '../../services/layoutService.js';
import { createRestaurantScene, isWebGLAvailable } from '../../utils/restaurantScene3D.js';
import AlertBox from '../components/AlertBox.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import EmptyState from '../components/EmptyState.jsx';

const ITEM_TYPES = ['CỔNG', 'CỬA_SỔ', 'QUẦY_ORDER', 'BẾP', 'BÀN_ĂN', 'LỐI_ĐI'];
const FLOORS = ['Ngoại thất', 'Tầng 1', 'Tầng 2'];

function createDefaultItem(floor) {
  return {
    _localKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    item_type: 'BÀN_ĂN',
    floor: floor || 'Tầng 1',
    pos_x: 0,
    pos_y: 0,
    pos_z: 0,
    rot_y: 0,
    width: 1.6,
    depth: 1.6,
    height: 0.85,
    label: '',
    table_id: '',
  };
}

export default function FacilityLayoutPage() {
  const { user } = useAuth();
  const isManager = user?.roleName === 'MANAGER';

  const { items, tables, loading, error: loadError, reload } = useRestaurantLayout();

  const [draftItems, setDraftItems] = useState([]);
  const [selectedKey, setSelectedKey] = useState(null);
  const [previewFloor, setPreviewFloor] = useState('Ngoại thất');
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState('');
  const [saveError, setSaveError] = useState('');
  const [webglOk] = useState(() => isWebGLAvailable());

  const previewRef = useRef(null);
  const sceneRef = useRef(null);

  useEffect(() => {
    const mapped = items.map((item) => ({
      ...item,
      _localKey: String(item.id),
      table_id: item.table_id ?? '',
      label: item.label ?? '',
    }));
    setDraftItems(mapped);
    setSelectedKey((prev) => {
      if (prev && mapped.some((m) => m._localKey === prev)) return prev;
      return mapped[0]?._localKey || null;
    });
  }, [items]);

  useEffect(() => {
    if (!webglOk || loading || !previewRef.current) return undefined;
    const ctrl = createRestaurantScene({
      container: previewRef.current,
      onItemSelect: (layoutItem) => {
        if (layoutItem?.id) {
          setSelectedKey(String(layoutItem.id));
        }
      },
    });
    sceneRef.current = ctrl;
    return () => {
      ctrl.dispose();
      sceneRef.current = null;
    };
  }, [webglOk, loading]);

  useEffect(() => {
    const ctrl = sceneRef.current;
    if (!ctrl) return;
    const normalizedForScene = draftItems.map((it) => ({
      ...it,
      id: it.id || it._localKey,
      table_id: it.table_id ? Number(it.table_id) : null,
    }));
    ctrl.updateSceneData({
      items: normalizedForScene,
      tables,
      selectedItemId: selectedKey,
    });
    if (previewFloor === 'Ngoại thất') {
      ctrl.setMode('exterior');
    } else {
      ctrl.setFloor(previewFloor);
      ctrl.setMode('interior');
    }
  }, [draftItems, tables, selectedKey, previewFloor]);

  const selectedItem = useMemo(
    () => draftItems.find((it) => it._localKey === selectedKey) || null,
    [draftItems, selectedKey]
  );

  const usedTableIds = useMemo(() => {
    const set = new Set();
    for (const it of draftItems) {
      if (it._localKey !== selectedKey && it.table_id) {
        set.add(Number(it.table_id));
      }
    }
    return set;
  }, [draftItems, selectedKey]);

  const updateSelectedField = (field, value) => {
    if (!isManager || !selectedKey) return;
    setSaveSuccess('');
    setSaveError('');
    setDraftItems((prev) =>
      prev.map((it) => {
        if (it._localKey !== selectedKey) return it;
        const next = { ...it, [field]: value };
        if (field === 'item_type' && value !== 'BÀN_ĂN') {
          next.table_id = '';
        }
        return next;
      })
    );
  };

  const handleAddItem = () => {
    if (!isManager) return;
    const created = createDefaultItem(previewFloor);
    setDraftItems((prev) => [...prev, created]);
    setSelectedKey(created._localKey);
    setSaveSuccess('');
    setSaveError('');
  };

  const handleDeleteSelected = () => {
    if (!isManager || !selectedKey) return;
    setDraftItems((prev) => {
      const next = prev.filter((it) => it._localKey !== selectedKey);
      setSelectedKey(next[0]?._localKey || null);
      return next;
    });
    setSaveSuccess('');
    setSaveError('');
  };

  const handleSaveAll = async () => {
    if (!isManager) return;
    setSaving(true);
    setSaveSuccess('');
    setSaveError('');
    try {
      const payload = draftItems.map((it) => ({
        ...(it.id ? { id: it.id } : {}),
        item_type: it.item_type,
        floor: it.floor,
        pos_x: Number(it.pos_x),
        pos_y: Number(it.pos_y),
        pos_z: Number(it.pos_z),
        rot_y: Number(it.rot_y),
        width: Number(it.width),
        depth: Number(it.depth),
        height: Number(it.height),
        label: it.label || null,
        table_id: it.item_type === 'BÀN_ĂN' && it.table_id ? Number(it.table_id) : null,
      }));
      await saveLayoutBatch(payload);
      await reload();
      setSaveSuccess('Đã lưu bố cục cơ sở vật chất thành công.');
    } catch (err) {
      setSaveError(
        err?.response?.data?.error?.message ||
          err?.message ||
          'Không thể lưu bố cục cơ sở vật chất.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <LoadingSpinner label="Đang tải bố cục cơ sở vật chất..." />;
  }

  return (
    <div className="container-fluid p-0">
      {!isManager && (
        <AlertBox
          variant="info"
          message="Bạn đang ở chế độ chỉ xem. Chỉ tài khoản có vai trò MANAGER mới được phép chỉnh sửa và lưu bố cục."
        />
      )}
      {loadError && <AlertBox variant="danger" message={loadError} />}
      {saveError && <AlertBox variant="danger" message={saveError} />}
      {saveSuccess && <AlertBox variant="success" message={saveSuccess} />}

      <div className="d-flex flex-wrap justify-content-between align-items-center mb-3" style={{ gap: '10px' }}>
        <div className="btn-group" role="group" aria-label="Chọn khu vực xem trước">
          {FLOORS.map((fl) => (
            <button
              key={fl}
              type="button"
              className={`btn btn-sm ${previewFloor === fl ? 'btn-dark' : 'btn-outline-secondary'}`}
              onClick={() => setPreviewFloor(fl)}
            >
              {fl}
            </button>
          ))}
        </div>

        {isManager && (
          <div className="d-flex" style={{ gap: '8px' }}>
            <button
              type="button"
              className="btn btn-sm btn-outline-primary"
              onClick={handleAddItem}
            >
              <i className="fas fa-plus mr-1" aria-hidden="true" />
              Thêm phần tử
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={handleSaveAll}
              disabled={saving}
            >
              <i className="fas fa-save mr-1" aria-hidden="true" />
              {saving ? 'Đang lưu...' : 'Lưu tất cả'}
            </button>
          </div>
        )}
      </div>

      <div className="row">
        <div className="col-lg-7 mb-3">
          <div className="card shadow-sm h-100">
            <div className="card-header bg-white font-weight-bold">
              Xem trước 3D ({previewFloor})
            </div>
            <div className="card-body p-2">
              {webglOk ? (
                <div
                  ref={previewRef}
                  style={{ width: '100%', height: '420px', borderRadius: '8px', overflow: 'hidden' }}
                />
              ) : (
                <div className="alert alert-warning mb-0">
                  Trình duyệt không hỗ trợ WebGL cho bản xem trước 3D.
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-lg-5 mb-3">
          <div className="card shadow-sm mb-3">
            <div className="card-header bg-white font-weight-bold">
              Danh sách phần tử ({draftItems.length})
            </div>
            <div className="card-body p-2" style={{ maxHeight: '200px', overflowY: 'auto' }}>
              {draftItems.length === 0 ? (
                <EmptyState title="Chưa có phần tử bố trí" description="Nhấn Thêm phần tử để bắt đầu." />
              ) : (
                <div className="list-group list-group-flush">
                  {draftItems.map((it) => (
                    <button
                      key={it._localKey}
                      type="button"
                      className={`list-group-item list-group-item-action py-2 px-3 d-flex justify-content-between align-items-center ${
                        it._localKey === selectedKey ? 'active' : ''
                      }`}
                      onClick={() => {
                        setSelectedKey(it._localKey);
                        setPreviewFloor(it.floor);
                      }}
                    >
                      <span>
                        <strong>{it.item_type}</strong> {it.label ? `— ${it.label}` : ''}
                      </span>
                      <small>{it.floor}</small>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {selectedItem && (
            <div className="card shadow-sm">
              <div className="card-header bg-white d-flex justify-content-between align-items-center">
                <span className="font-weight-bold">Thuộc tính phần tử</span>
                {isManager && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={handleDeleteSelected}
                  >
                    Xóa
                  </button>
                )}
              </div>
              <div className="card-body">
                <div className="form-row">
                  <div className="form-group col-md-6">
                    <label className="small font-weight-bold">Loại phần tử</label>
                    <select
                      className="form-control form-control-sm"
                      value={selectedItem.item_type}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('item_type', e.target.value)}
                    >
                      {ITEM_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group col-md-6">
                    <label className="small font-weight-bold">Khu vực / Tầng</label>
                    <select
                      className="form-control form-control-sm"
                      value={selectedItem.floor}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('floor', e.target.value)}
                    >
                      {FLOORS.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-4">
                    <label className="small font-weight-bold">Pos X</label>
                    <input
                      type="number"
                      step="0.5"
                      className="form-control form-control-sm"
                      value={selectedItem.pos_x}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('pos_x', e.target.value)}
                    />
                  </div>
                  <div className="form-group col-4">
                    <label className="small font-weight-bold">Pos Y</label>
                    <input
                      type="number"
                      step="0.5"
                      className="form-control form-control-sm"
                      value={selectedItem.pos_y}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('pos_y', e.target.value)}
                    />
                  </div>
                  <div className="form-group col-4">
                    <label className="small font-weight-bold">Pos Z</label>
                    <input
                      type="number"
                      step="0.5"
                      className="form-control form-control-sm"
                      value={selectedItem.pos_z}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('pos_z', e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group col-3">
                    <label className="small font-weight-bold">Rộng</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      className="form-control form-control-sm"
                      value={selectedItem.width}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('width', e.target.value)}
                    />
                  </div>
                  <div className="form-group col-3">
                    <label className="small font-weight-bold">Sâu</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      className="form-control form-control-sm"
                      value={selectedItem.depth}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('depth', e.target.value)}
                    />
                  </div>
                  <div className="form-group col-3">
                    <label className="small font-weight-bold">Cao</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      className="form-control form-control-sm"
                      value={selectedItem.height}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('height', e.target.value)}
                    />
                  </div>
                  <div className="form-group col-3">
                    <label className="small font-weight-bold">Xoay (°)</label>
                    <input
                      type="number"
                      step="15"
                      className="form-control form-control-sm"
                      value={selectedItem.rot_y}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('rot_y', e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="small font-weight-bold">Nhãn hiển thị</label>
                  <input
                    type="text"
                    maxLength={100}
                    className="form-control form-control-sm"
                    value={selectedItem.label}
                    disabled={!isManager}
                    onChange={(e) => updateSelectedField('label', e.target.value)}
                  />
                </div>

                {selectedItem.item_type === 'BÀN_ĂN' && (
                  <div className="form-group mb-0">
                    <label className="small font-weight-bold">Liên kết bàn ăn</label>
                    <select
                      className="form-control form-control-sm"
                      value={selectedItem.table_id}
                      disabled={!isManager}
                      onChange={(e) => updateSelectedField('table_id', e.target.value)}
                    >
                      <option value="">-- Không liên kết --</option>
                      {tables.map((t) => (
                        <option
                          key={t.id}
                          value={t.id}
                          disabled={usedTableIds.has(t.id)}
                        >
                          {t.code} ({t.area} - {t.capacity} chỗ)
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
