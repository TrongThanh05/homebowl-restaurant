// src/services/layout.service.js
// Validation, business rules, and repository orchestration for restaurant layout items

import * as defaultRepo from '../repositories/layout.repository.js';
import { badRequest, conflict, notFound, internal } from '../utils/errors.js';

export const VALID_ITEM_TYPES = Object.freeze([
  'CỔNG',
  'CỬA_SỔ',
  'QUẦY_ORDER',
  'BẾP',
  'BÀN_ĂN',
  'LỐI_ĐI',
]);

export const VALID_FLOORS = Object.freeze([
  'Ngoại thất',
  'Tầng 1',
  'Tầng 2',
]);

export const VALID_TABLE_AREAS = Object.freeze([
  'Tầng 1',
  'Tầng 2',
  'Sân vườn',
]);

const LIMITS = {
  posX: { min: -200, max: 200 },
  posY: { min: -20, max: 50 },
  posZ: { min: -200, max: 200 },
  rotY: { min: -360, max: 360 },
  size: { min: 0.1, max: 100 },
  labelMax: 100,
  maxBatchItems: 200,
};

function parsePositiveId(rawId, fieldName = 'id') {
  const num = Number(rawId);
  if (!Number.isInteger(num) || num <= 0) {
    throw badRequest(`${fieldName} không hợp lệ`);
  }
  return num;
}

function parseBoundedNumber(value, field, { min, max }, defaultValue) {
  const raw = value === undefined || value === null || value === '' ? defaultValue : value;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw badRequest(`Trường ${field} phải là số hợp lệ`);
  }
  if (num < min || num > max) {
    throw badRequest(`Trường ${field} phải nằm trong khoảng [${min}, ${max}]`);
  }
  return Math.round(num * 100) / 100;
}

export function validateLayoutItemInput(body, { allowOptionalId = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Dữ liệu phần tử bố trí không hợp lệ');
  }

  const itemType = typeof body.item_type === 'string' ? body.item_type.trim() : '';
  if (!VALID_ITEM_TYPES.includes(itemType)) {
    throw badRequest(`item_type không hợp lệ. Chỉ chấp nhận: ${VALID_ITEM_TYPES.join(', ')}`);
  }

  const floor = typeof body.floor === 'string' ? body.floor.trim() : '';
  if (!VALID_FLOORS.includes(floor)) {
    throw badRequest(`floor không hợp lệ. Chỉ chấp nhận: ${VALID_FLOORS.join(', ')}`);
  }

  const pos_x = parseBoundedNumber(body.pos_x, 'pos_x', LIMITS.posX, 0);
  const pos_y = parseBoundedNumber(body.pos_y, 'pos_y', LIMITS.posY, 0);
  const pos_z = parseBoundedNumber(body.pos_z, 'pos_z', LIMITS.posZ, 0);
  const rot_y = parseBoundedNumber(body.rot_y, 'rot_y', LIMITS.rotY, 0);
  const width = parseBoundedNumber(body.width, 'width', LIMITS.size, 1);
  const depth = parseBoundedNumber(body.depth, 'depth', LIMITS.size, 1);
  const height = parseBoundedNumber(body.height, 'height', LIMITS.size, 1);

  let label = null;
  if (body.label !== undefined && body.label !== null) {
    if (typeof body.label !== 'string') {
      throw badRequest('Trường label phải là chuỗi ký tự');
    }
    const trimmed = body.label.trim();
    if (trimmed.length > LIMITS.labelMax) {
      throw badRequest(`Trường label không được vượt quá ${LIMITS.labelMax} ký tự`);
    }
    label = trimmed || null;
  }

  let table_id = null;
  if (body.table_id !== undefined && body.table_id !== null && body.table_id !== '') {
    if (itemType !== 'BÀN_ĂN') {
      throw badRequest('Chỉ phần tử loại BÀN_ĂN mới được liên kết với bàn ăn');
    }
    table_id = parsePositiveId(body.table_id, 'table_id');
  }

  const normalized = {
    item_type: itemType,
    floor,
    pos_x,
    pos_y,
    pos_z,
    rot_y,
    width,
    depth,
    height,
    label,
    table_id,
  };

  if (allowOptionalId && body.id !== undefined && body.id !== null && body.id !== '') {
    normalized.id = parsePositiveId(body.id, 'id');
  }

  return normalized;
}

function mapRepositoryError(err) {
  if (err && err.statusCode) {
    return err;
  }
  const msg = String(err?.message || '');
  if (err?.number === 2627 || err?.number === 2601 || msg.includes('UX_restaurant_layout_items_table_id')) {
    return conflict('Bàn ăn đã được gắn vào phần tử khác');
  }
  if (err?.number === 547 || msg.includes('FK_restaurant_layout_items_dining_tables')) {
    return badRequest('Bàn ăn liên kết không tồn tại hoặc dữ liệu vi phạm ràng buộc');
  }
  return internal('Không thể xử lý dữ liệu bố trí nhà hàng');
}

export function createLayoutService(repo = defaultRepo) {
  async function ensureValidTableAssignment(tableId, excludeItemId = null) {
    if (tableId === null) return;
    const table = await repo.findDiningTableById(tableId);
    if (!table) {
      throw badRequest(`Bàn ăn với id=${tableId} không tồn tại`);
    }
    const existing = await repo.findLayoutItemByTableId(tableId, excludeItemId);
    if (existing) {
      throw conflict(`Bàn ăn ${table.code || tableId} đã được gắn vào phần tử khác`);
    }
  }

  return {
    async listLayout(query = {}) {
      const floor = typeof query.floor === 'string' ? query.floor.trim() : '';
      if (floor && !VALID_FLOORS.includes(floor)) {
        throw badRequest(`floor không hợp lệ. Chỉ chấp nhận: ${VALID_FLOORS.join(', ')}`);
      }
      try {
        return await repo.listLayoutItems({ floor: floor || undefined });
      } catch (err) {
        throw mapRepositoryError(err);
      }
    },

    async listPublicTables(query = {}) {
      const area = typeof query.area === 'string' ? query.area.trim() : '';
      if (area && !VALID_TABLE_AREAS.includes(area)) {
        throw badRequest(`area không hợp lệ. Chỉ chấp nhận: ${VALID_TABLE_AREAS.join(', ')}`);
      }
      try {
        return await repo.listPublicTables({ area: area || undefined });
      } catch (err) {
        throw mapRepositoryError(err);
      }
    },

    async createLayoutItem(body) {
      const data = validateLayoutItemInput(body);
      await ensureValidTableAssignment(data.table_id, null);
      try {
        return await repo.createLayoutItem(data);
      } catch (err) {
        throw mapRepositoryError(err);
      }
    },

    async updateLayoutItem(rawId, body) {
      const id = parsePositiveId(rawId, 'id');
      const existing = await repo.getLayoutItemById(id);
      if (!existing) {
        throw notFound('Không tìm thấy phần tử bố trí');
      }
      const data = validateLayoutItemInput(body);
      await ensureValidTableAssignment(data.table_id, id);
      try {
        const updated = await repo.updateLayoutItem(id, data);
        if (!updated) throw notFound('Không tìm thấy phần tử bố trí');
        return updated;
      } catch (err) {
        throw mapRepositoryError(err);
      }
    },

    async deleteLayoutItem(rawId) {
      const id = parsePositiveId(rawId, 'id');
      try {
        const deleted = await repo.deleteLayoutItem(id);
        if (!deleted) {
          throw notFound('Không tìm thấy phần tử bố trí');
        }
        return { deleted: true, id };
      } catch (err) {
        throw mapRepositoryError(err);
      }
    },

    async saveLayoutBatch(rawItems) {
      if (!Array.isArray(rawItems)) {
        throw badRequest('Danh sách phần tử phải là một mảng');
      }
      if (rawItems.length > LIMITS.maxBatchItems) {
        throw badRequest(`Số lượng phần tử tối đa mỗi lần lưu là ${LIMITS.maxBatchItems}`);
      }

      const normalizedItems = rawItems.map((item) =>
        validateLayoutItemInput(item, { allowOptionalId: true })
      );

      const seenTableIds = new Set();
      for (const item of normalizedItems) {
        if (item.table_id !== null) {
          if (seenTableIds.has(item.table_id)) {
            throw conflict(`Bàn ăn id=${item.table_id} bị gắn trùng trong danh sách`);
          }
          seenTableIds.add(item.table_id);

          const table = await repo.findDiningTableById(item.table_id);
          if (!table) {
            throw badRequest(`Bàn ăn với id=${item.table_id} không tồn tại`);
          }
        }
      }

      try {
        return await repo.saveLayoutBatch(normalizedItems);
      } catch (err) {
        throw mapRepositoryError(err);
      }
    },
  };
}

const defaultService = createLayoutService();

export const listLayout = defaultService.listLayout;
export const listPublicTables = defaultService.listPublicTables;
export const createLayoutItem = defaultService.createLayoutItem;
export const updateLayoutItem = defaultService.updateLayoutItem;
export const deleteLayoutItem = defaultService.deleteLayoutItem;
export const saveLayoutBatch = defaultService.saveLayoutBatch;
