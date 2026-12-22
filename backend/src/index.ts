import express from 'express';

const app = express();

app.use(express.json());

// No consulta la base de datos para que Neon pueda dormirse
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

export default app;
