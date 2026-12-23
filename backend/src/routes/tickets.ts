import { Router } from 'express';
import { createTicket, listTickets, getTicket, createReply, assignTicket, updateStatus } from '../controllers/tickets';
import { requireAuth, requireClient, requireAgent } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, listTickets);
router.post('/', requireAuth, requireClient, createTicket);
router.get('/:id', requireAuth, getTicket);
router.post('/:id/replies', requireAuth, createReply);
router.patch('/:id/assign', requireAuth, requireAgent, assignTicket);
router.patch('/:id/status', requireAuth, requireAgent, updateStatus);

export default router;
