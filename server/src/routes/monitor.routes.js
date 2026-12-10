import { Router } from 'express';
import * as monitors from '../controllers/monitor.controller.js';
import { listIncidents } from '../controllers/incident.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createMonitorSchema, updateMonitorSchema } from '../validators/schemas.js';

export const monitorRouter = Router();
monitorRouter.use(requireAuth);

monitorRouter.get('/', monitors.listMonitors);
monitorRouter.post('/', validate(createMonitorSchema), monitors.createMonitor);
monitorRouter.get('/:id', monitors.getMonitor);
monitorRouter.patch('/:id', validate(updateMonitorSchema), monitors.updateMonitor);
monitorRouter.delete('/:id', monitors.deleteMonitor);
monitorRouter.get('/:id/checks', monitors.listChecks);
monitorRouter.get('/:id/incidents', monitors.listMonitorIncidents);
monitorRouter.post('/:id/check', monitors.runCheckNow);

export const incidentRouter = Router();
incidentRouter.get('/', requireAuth, listIncidents);
