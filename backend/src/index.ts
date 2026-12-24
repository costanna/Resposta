import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import authRoutes from './routes/auth';
import ticketRoutes from './routes/tickets';

const app = express();

// Detrás de Vercel, req.ip tiene que ser la del visitante y no la del proxy
app.set('trust proxy', 1);

app.use(cors({ origin: process.env.FRONTEND_URL }));
app.use(express.json());

// No consulta la base de datos para que Neon pueda dormirse
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/tickets', ticketRoutes);

// Express reconoce el manejador de errores porque tiene 4 parámetros
app.use((error: any, req: Request, res: Response, next: NextFunction) => {
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'JSON no válido' });
    return;
  }

  console.error(error);
  res.status(500).json({ error: 'Error interno' });
});

export default app;
