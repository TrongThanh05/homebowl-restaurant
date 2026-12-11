// src/controllers/reservations.controller.js

import * as defaultReservationsService from '../services/reservations.service.js';
import { sendSuccess, sendError, readJsonBody } from '../utils/http.js';
import { env } from '../config/env.js';

export function createReservationsController(reservationsService = defaultReservationsService) {
  return {
    async getAvailability(req, res) {
      try {
        const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
        const data = await reservationsService.getAvailability(query);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },

    async getRestaurantLayout(req, res) {
      try {
        const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
        const data = await reservationsService.getRestaurantLayout(query);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },

    async createReservation(req, res) {
      try {
        const body = await readJsonBody(req, env.MAX_BODY_BYTES);
        const data = await reservationsService.createPublic(body, req.user || null);
        sendSuccess(res, data, 201);
      } catch (err) {
        sendError(res, err);
      }
    },

    async lookupReservationByCode(req, res) {
      try {
        const data = await reservationsService.lookupByCode(req.params.code);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },

    async cancelReservationByCode(req, res) {
      try {
        const body = await readJsonBody(req, env.MAX_BODY_BYTES);
        const data = await reservationsService.cancelByCode(req.params.code, body, req.user || null);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },

    async lookupReservationPost(req, res) {
      try {
        const body = await readJsonBody(req, env.MAX_BODY_BYTES);
        const data = await reservationsService.lookupByCodeAndPhone(body);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },

    async cancelReservationPost(req, res) {
      try {
        const body = await readJsonBody(req, env.MAX_BODY_BYTES);
        const data = await reservationsService.cancelByCodeAndPhone(body);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },

    async createAdminReservation(req, res) {
      try {
        const body = await readJsonBody(req, env.MAX_BODY_BYTES);
        const data = await reservationsService.createAdmin(body);
        sendSuccess(res, data, 201);
      } catch (err) {
        sendError(res, err);
      }
    },

    async listReservations(req, res) {
      try {
        const query = Object.fromEntries(new URL('http://x' + req.url).searchParams);
        const data = await reservationsService.listReservations(query);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },

    async getReservation(req, res) {
      try {
        const data = await reservationsService.getReservationById(req.params.id);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },

    async updateReservation(req, res) {
      try {
        const body = await readJsonBody(req, env.MAX_BODY_BYTES);
        const data = await reservationsService.updateReservation(req.params.id, body, req.user || null);
        sendSuccess(res, data);
      } catch (err) {
        sendError(res, err);
      }
    },
  };
}

const defaultController = createReservationsController();

export const getAvailability = defaultController.getAvailability;
export const getRestaurantLayout = defaultController.getRestaurantLayout;
export const createReservation = defaultController.createReservation;
export const lookupReservationByCode = defaultController.lookupReservationByCode;
export const cancelReservationByCode = defaultController.cancelReservationByCode;
export const createAdminReservation = defaultController.createAdminReservation;
export const listReservations = defaultController.listReservations;
export const getReservation = defaultController.getReservation;
export const updateReservation = defaultController.updateReservation;
