// src/pages/RestaurantArchitecture.jsx
// Public 3D Restaurant Architecture page (/RestaurantArchitecture)

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getImage } from '../utils/images';
import { useRestaurantLayout } from '../hooks/useRestaurantLayout';
import { createRestaurantScene, isWebGLAvailable } from '../utils/restaurantScene3D';
import TableInfoModal from '../components/architecture/TableInfoModal';
import ArchitectureFallback from '../components/architecture/ArchitectureFallback';
import './RestaurantArchitecture.css';

const FLOORS = ['Tầng 1', 'Tầng 2'];

export default function RestaurantArchitecture() {
  const { items, tables, tablesByArea, loading, error, isEmpty, reload } = useRestaurantLayout();

  const [mode, setMode] = useState('exterior');
  const [floor, setFloor] = useState('Tầng 1');
  const [selectedTable, setSelectedTable] = useState(null);
  const [webglSupported, setWebglSupported] = useState(() => isWebGLAvailable());

  const containerRef = useRef(null);
  const sceneControllerRef = useRef(null);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const handleEnterInterior = useCallback(() => {
    setMode('interior');
  }, []);

  const handleBackToExterior = useCallback(() => {
    setMode('exterior');
  }, []);

  const handleResetCamera = useCallback(() => {
    sceneControllerRef.current?.resetCamera();
  }, []);

  // Initialize Three.js scene once when WebGL is available and data is ready
  useEffect(() => {
    if (!webglSupported || loading || error || isEmpty || !containerRef.current) {
      return undefined;
    }

    let controller;
    try {
      controller = createRestaurantScene({
        container: containerRef.current,
        prefersReducedMotion,
        onGateClick: () => setMode('interior'),
        onTableClick: (table) => {
          if (table) setSelectedTable(table);
        },
      });
    } catch {
      setWebglSupported(false);
      return undefined;
    }

    sceneControllerRef.current = controller;
    controller.updateSceneData({ items, tables });
    controller.setMode(mode);
    controller.setFloor(floor);

    return () => {
      controller.dispose();
      sceneControllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webglSupported, loading, error, isEmpty, prefersReducedMotion]);

  useEffect(() => {
    sceneControllerRef.current?.updateSceneData({ items, tables });
  }, [items, tables]);

  useEffect(() => {
    sceneControllerRef.current?.setMode(mode);
  }, [mode]);

  useEffect(() => {
    sceneControllerRef.current?.setFloor(floor);
  }, [floor]);

  const handleCanvasKeyDown = (e) => {
    const ctrl = sceneControllerRef.current;
    if (!ctrl) return;
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        ctrl.panBy(-1.5, 0);
        break;
      case 'ArrowRight':
        e.preventDefault();
        ctrl.panBy(1.5, 0);
        break;
      case 'ArrowUp':
        e.preventDefault();
        ctrl.panBy(0, -1.5);
        break;
      case 'ArrowDown':
        e.preventDefault();
        ctrl.panBy(0, 1.5);
        break;
      case '+':
      case '=':
        e.preventDefault();
        ctrl.zoomBy(0.88);
        break;
      case '-':
      case '_':
        e.preventDefault();
        ctrl.zoomBy(1.12);
        break;
      case 'r':
      case 'R':
        e.preventDefault();
        ctrl.resetCamera();
        break;
      default:
        break;
    }
  };

  const activeArea = mode === 'exterior' ? 'Sân vườn' : floor;
  const activeTables = tablesByArea[activeArea] || [];

  return (
    <>
      <section
        className="bg-title-page flex-c-m p-t-160 p-b-80 p-l-15 p-r-15"
        style={{ backgroundImage: `url(${getImage('bg-title-page-02.jpg')})` }}
      >
        <h2 className="tit6 t-center">Kiến trúc nhà hàng 3D</h2>
      </section>

      <section className="arch-page p-t-60 p-b-80">
        <div className="container">
          <div className="d-flex flex-wrap justify-content-between align-items-center mb-3" style={{ gap: '12px' }}>
            <div className="btn-group" role="group" aria-label="Chế độ xem kiến trúc">
              <button
                type="button"
                className={`btn arch-control-btn ${mode === 'exterior' ? 'btn-danger' : 'btn-outline-secondary'}`}
                onClick={handleBackToExterior}
                aria-pressed={mode === 'exterior'}
                aria-label="Xem ngoại thất nhà hàng"
              >
                Ngoại thất
              </button>
              <button
                type="button"
                className={`btn arch-control-btn ${mode === 'interior' ? 'btn-danger' : 'btn-outline-secondary'}`}
                onClick={handleEnterInterior}
                aria-pressed={mode === 'interior'}
                aria-label="Vào bên trong nội thất"
              >
                Nội thất
              </button>
            </div>

            {mode === 'interior' && (
              <div className="btn-group" role="group" aria-label="Chọn tầng nội thất">
                {FLOORS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`btn arch-control-btn ${floor === f ? 'btn-dark' : 'btn-outline-dark'}`}
                    onClick={() => setFloor(f)}
                    aria-pressed={floor === f}
                    aria-label={`Chọn ${f}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              className="btn btn-outline-primary arch-control-btn"
              onClick={handleResetCamera}
              disabled={!webglSupported || loading}
              aria-label="Đặt lại góc nhìn camera"
            >
              <i className="fa fa-refresh mr-1" aria-hidden="true" />
              Đặt lại góc nhìn
            </button>
          </div>

          {loading ? (
            <div className="text-center py-5 bg-white rounded border" role="status" aria-live="polite">
              <div className="spinner-border text-danger mb-2" role="status" aria-hidden="true" />
              <p className="mb-0 text-muted">Đang tải mô hình kiến trúc nhà hàng...</p>
            </div>
          ) : error ? (
            <div className="alert alert-danger d-flex justify-content-between align-items-center" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                onClick={reload}
                aria-label="Thử tải lại dữ liệu kiến trúc"
              >
                Thử lại
              </button>
            </div>
          ) : isEmpty ? (
            <div className="alert alert-info" role="status">
              Hiện chưa có dữ liệu bố trí kiến trúc hoặc bàn ăn nào.
            </div>
          ) : !webglSupported ? (
            <ArchitectureFallback
              mode={mode}
              floor={floor}
              items={items}
              tables={tables}
              onSelectTable={setSelectedTable}
              onEnterInterior={handleEnterInterior}
            />
          ) : (
            <div className="arch-viewport-wrap shadow-sm">
              <div
                ref={containerRef}
                className="arch-canvas-host"
                tabIndex={0}
                role="application"
                aria-label="Mô hình 3D nhà hàng HomeBowl. Dùng chuột hoặc phím mũi tên để di chuyển, +/- để thu phóng, R để đặt lại góc nhìn."
                onKeyDown={handleCanvasKeyDown}
              />
            </div>
          )}

          <div className="row mt-4 align-items-center">
            <div className="col-lg-7 mb-3 mb-lg-0">
              <p className="text-muted small mb-1">
                <strong>Hướng dẫn:</strong> Kéo chuột (hoặc 1 ngón) để xoay, lăn chuột (hoặc 2 ngón) để phóng to/thu nhỏ, giữ chuột phải hoặc Shift để di chuyển.
                {mode === 'exterior' ? ' Nhấn vào cổng để đi vào bên trong.' : ' Nhấn vào bàn ăn để xem mã bàn, sức chứa và trạng thái.'}
              </p>
              <div className="d-flex flex-wrap small text-secondary" style={{ gap: '14px' }}>
                <span><span className="arch-legend-dot bg-success" />Còn trống</span>
                <span><span className="arch-legend-dot bg-danger" />Đang dùng</span>
                <span><span className="arch-legend-dot bg-warning" />Đã đặt</span>
                <span><span className="arch-legend-dot bg-secondary" />Ngưng phục vụ</span>
              </div>
            </div>

            <div className="col-lg-5">
              <div className="d-flex flex-wrap justify-content-lg-end" style={{ gap: '6px' }}>
                {activeTables.map((table) => (
                  <button
                    key={table.id}
                    type="button"
                    className="btn btn-sm btn-outline-dark arch-control-btn"
                    onClick={() => setSelectedTable(table)}
                    aria-label={`Xem thông tin bàn ${table.code}`}
                  >
                    {table.code}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <TableInfoModal
        table={selectedTable}
        show={Boolean(selectedTable)}
        onClose={() => setSelectedTable(null)}
      />
    </>
  );
}
