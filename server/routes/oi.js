import { Router } from 'express';
import { getNiftyOI as getNseNiftyOI } from '../services/nse.js';
import { getNiftyOI as getAngelOneNiftyOI } from '../services/angelone.js';

const router = Router();

router.get('/', async (req, res) => {
  try {
    const win = Math.min(30, Math.max(4, Number(req.query.win) || 12));
    const nearDays = req.query.nearDays === undefined ? 1 : Number(req.query.nearDays);
    const provider = process.env.OI_PROVIDER || 'nse';
    const getOI = provider === 'angelone' ? getAngelOneNiftyOI : provider === 'nse' ? getNseNiftyOI : null;
    if (!getOI) throw new Error(`Unsupported OI_PROVIDER: ${provider}`);
    res.json(await getOI({ expiry: req.query.expiry, win, nearDays: Number.isFinite(nearDays) ? nearDays : 1 }));
  } catch (e) {
    res.status(503).json({ error: 'Live OI feed unavailable', detail: e.message });
  }
});

export default router;
