**Español** | [English](README.en.md)

# Resolta

App de tickets de soporte. Un cliente abre una incidencia y un agente se la asigna, responde y la resuelve.

Tiene dos roles con permisos distintos, una API en Node.js con PostgreSQL y una web en React.

**Pruébala:** https://resolta-theta.vercel.app

![Un ticket en curso visto por el agente](docs/capturas/detalle-agente.png)

| Lista del agente | Tickets del cliente en el móvil |
|---|---|
| ![Lista de tickets con el filtro por estado](docs/capturas/lista-agente.png) | ![Lista de tickets en el móvil](docs/capturas/lista-movil.png) |

| Acceso | Ticket nuevo |
|---|---|
| ![Pantalla de acceso](docs/capturas/acceso.png) | ![Formulario de ticket nuevo](docs/capturas/nuevo-ticket.png) |

![Lista de tickets en modo oscuro](docs/capturas/modo-oscuro.png)

## Usuarios de prueba

| Rol | Email | Contraseña |
|---|---|---|
| Cliente | `cliente@resolta.dev` | `demo1234` |
| Agente | `agente@resolta.dev` | `demo1234` |

La pantalla de acceso tiene un botón para entrar con cada uno. Son cuentas públicas, así que no escribas datos reales.

## Qué se puede hacer

- **Cliente:** registrarse, abrir tickets, ver los suyos y responder.
- **Agente:** ver todos los tickets, filtrarlos por estado, asignarse los que no tienen agente, responder, resolver y reabrir.

Los dos pueden buscar tickets por el asunto. El agente ve además cuántos hay abiertos, en curso y resueltos.

La web está en español, catalán e inglés, y tiene modo claro y oscuro. La primera vez sigue el modo del sistema y después recuerda lo que elijas. Los tickets y las respuestas no se traducen.

## Tecnologías

- **Web:** React, TypeScript, Vite y React Router
- **API:** Node.js, Express y TypeScript
- **Base de datos:** PostgreSQL, con SQL escrito a mano
- **Acceso:** JWT y bcrypt
- **Tests:** Jest, Supertest y Playwright
- **Entorno:** Docker Compose y GitHub Actions

## Arrancar en local

Hacen falta Node.js 24 y Docker.

1. Crea `backend/.env`:

   ```env
   DATABASE_URL=postgres://resolta:resolta@localhost:5434/resolta
   TEST_DATABASE_URL=postgres://resolta:resolta@localhost:5434/resolta_test
   JWT_SECRET=pon-aqui-un-texto-largo-y-aleatorio
   FRONTEND_URL=http://localhost:5173
   ```

2. Crea `frontend/.env`:

   ```env
   VITE_API_URL=http://localhost:3000/api
   ```

3. Desde la raíz, arranca la base de datos y la API:

   ```bash
   docker compose up -d --wait
   cd backend
   npm install
   npm run db:schema
   npm run db:seed
   npm run dev
   ```

   `db:seed` borra lo que haya en la base de datos y crea los usuarios y tickets de prueba.

4. En otra terminal, desde la raíz, arranca la web:

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

5. Abre `http://localhost:5173`.

## Tests

En `backend`, los tests de la API usan una base de datos aparte:

```bash
npm run db:schema:test
npm test
```

En `frontend`, el test de Playwright sigue un ticket desde que el cliente lo abre hasta que el agente lo resuelve. Necesita los datos de prueba (`db:seed`):

```bash
npx playwright install chromium
npm run test:e2e
```

## API

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /api/health` | Todos | Comprueba que la API responde |
| `POST /api/auth/register` | Todos | Crea un cliente |
| `POST /api/auth/login` | Todos | Inicia sesión |
| `GET /api/tickets?status=&search=&page=` | Con sesión | Lista los tickets que puede ver, de 12 en 12 |
| `POST /api/tickets` | Cliente | Crea un ticket |
| `GET /api/tickets/:id` | Con sesión | Devuelve un ticket con sus respuestas |
| `POST /api/tickets/:id/replies` | Dueño o agente asignado | Añade una respuesta |
| `PATCH /api/tickets/:id/assign` | Agente | Se asigna un ticket libre |
| `PATCH /api/tickets/:id/status` | Agente asignado | Resuelve o reabre |

## Decisiones

**Dos agentes no pueden quedarse el mismo ticket.** La asignación es un solo `UPDATE` con la condición `agent_id IS NULL`. Si dos agentes pulsan a la vez, PostgreSQL solo deja pasar a uno y el otro recibe un 409. Hay un test que lanza las dos peticiones juntas.

**Los permisos se comprueban en la API.** La web oculta los botones que no tocan, pero la API vuelve a comprobarlo. Si un cliente pide un ticket ajeno recibe un 404, igual que si no existiera.

**El email repetido lo detecta la base de datos.** La columna es `UNIQUE`, así que dos registros simultáneos con el mismo email tampoco crean dos cuentas.

**`/api/health` no consulta la base de datos.** Así, una comprobación periódica no la mantiene encendida sin motivo.

**Los idiomas no usan ninguna librería.** Los textos están en `frontend/src/texts.ts`, con un objeto por idioma. TypeScript da un error si a uno le falta un texto.

## Límites conocidos

- El límite de inicio de sesión (5 fallos en 15 minutos) va por email e IP, así que no frena a quien cambie de IP.
- El token se guarda en `localStorage`. Una cookie `HttpOnly` lo protegería mejor frente a scripts maliciosos.
- `db:schema` crea las tablas que faltan, pero no modifica las que ya existen.

El diseño completo está en [docs/diseno.md](docs/diseno.md).
