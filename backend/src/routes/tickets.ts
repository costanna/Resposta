import { Router } from 'express';
import { createTicket, listTickets } from '../controllers/tickets';
import { requireAuth, requireClient } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, listTickets);
router.post('/', requireAuth, requireClient, createTicket);

export default router;
