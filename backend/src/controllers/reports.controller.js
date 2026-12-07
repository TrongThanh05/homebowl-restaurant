// src/controllers/reports.controller.js

import * as reportsService from '../services/reports.service.js';
import { sendSuccess, sendError } from '../utils/http.js';

export async function revenueReport(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data = await reportsService.revenueReport(query);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function topItemsReport(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data = await reportsService.topItemsReport(query);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function overviewReport(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const data = await reportsService.overviewReport(query);
    sendSuccess(res, data);
  } catch (err) { sendError(res, err); }
}

export async function exportReportsCsv(req, res) {
  try {
    const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
    const csv = await reportsService.exportRevenueCsv(query);
    const from = (query.from || 'report').replace(/[^0-9-]/g, '');
    const to = (query.to || 'export').replace(/[^0-9-]/g, '');
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="revenue-${from}-${to}.csv"`,
      'Cache-Control': 'no-store',
    });
    res.end(csv);
  } catch (err) { sendError(res, err); }
}
