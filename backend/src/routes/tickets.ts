import { Router } from 'express';
import { createTicket, listTickets, getTicket, createReply } from '../controllers/tickets';
import { requireAuth, requireClient } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, listTickets);
router.post('/', requireAuth, requireClient, createTicket);
router.get('/:id', requireAuth, getTicket);
router.post('/:id/replies', requireAuth, createReply);

export default router;
