import request from 'supertest';
import app from '../src/index';

describe('GET /api/health', () => {
  it('responde 200 y status ok', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
