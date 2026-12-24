# Resolta: plan de desarrollo

**Meta:** una app de tickets de soporte con dos roles, probada y desplegada.

**Diseño:** [diseno.md](diseno.md). Las reglas de negocio, las rutas y los códigos de error están allí.

## Decisiones comunes

- Node 24, TypeScript 6 (ts-jest aún no admite la 7), Express 5 y PostgreSQL 17.
- `backend` y `frontend` tienen cada uno su `package.json`.
- En local, PostgreSQL escucha en el puerto 5434 porque el 5432 y el 5433 ya están ocupados.
- Los tests usan otra base de datos, `resolta_test`, y la vacían antes de cada prueba.
- Funciones flecha, una cosa por línea y try/catch en todo lo que guarda o modifica datos.
- El back responde los errores con `{ error: string }`. El front muestra sus propios mensajes.
- Un commit por paso, con permiso previo.

Variables de `backend/.env` (no se sube): `DATABASE_URL`, `TEST_DATABASE_URL`, `JWT_SECRET` y `FRONTEND_URL`.

## Casos que se suelen escapar

Cada uno tiene su test en el paso indicado.

1. Un email con mayúsculas o espacios es el mismo usuario (paso 2).
2. Un JSON mal formado devuelve 400, no 500 (paso 2).
3. Un título con solo espacios devuelve 400 (paso 3).
4. Un id que no es un número, o demasiado grande, devuelve 404 (paso 4).
5. Un token caducado devuelve al usuario al login (paso 7).

---

## Paso 1. Base del back-end

**Archivos:** `.gitignore`, `docker-compose.yml`, `docker/create-test-db.sql` y, en `backend/`: `package.json`, `tsconfig.json`, `jest.config.js`, `.env`, `src/index.ts`, `src/local.ts`, `src/db.ts`, `sql/schema.sql`, `scripts/schema.ts`, `tests/setup.ts`, `tests/health.test.ts`, `tests/schema.test.ts`.

**Deja listo:**

- `src/index.ts`: `export default app`, sin `listen`, que es lo que necesita Vercel.
- `src/local.ts`: arranca `app` en el puerto 3000 para trabajar en local.
- `src/db.ts`: `export const pool: Pool`.
- Comandos: `npm run dev`, `npm run db:schema`, `npm run db:schema:test`, `npm test`, `npm run typecheck`.

**Tareas:**

- [ ] Test: `GET /api/health` devuelve 200 y `{ status: 'ok' }`.
- [ ] Test: existen las tablas `users`, `tickets` y `replies`.
- [ ] Test: la base de datos rechaza un `role` y un `status` desconocidos.
- [ ] Comprobar que fallan, escribir el código y comprobar que pasan.
- [ ] Arrancar con `npm run dev` y abrir `/api/health`.

## Paso 2. Registro y login

**Archivos:** `src/routes/auth.ts`, `src/controllers/auth.ts`, `src/middleware/auth.ts`, `tests/auth.test.ts`; se modifica `src/index.ts`.

**Deja listo:**

- `register(req, res)` y `login(req, res)`. Ambos devuelven `{ token, user: { id, name, email, role } }`.
- `requireAuth(req, res, next)`: lee `Authorization: Bearer <token>` y guarda `{ id, role }` en `res.locals.user`.
- `requireRole(role)` no se crea, porque sería una función que devuelve otra. En su lugar: `requireClient` y `requireAgent`.
- Un manejador de errores al final de `index.ts`: 400 si el JSON no es válido, 500 en el resto.
- `cors` limitado a `FRONTEND_URL`.

**Reglas:** nombre obligatorio, email con `@`, contraseña de 8 a 72 caracteres (bcrypt ignora lo que pasa de 72 bytes). El email se guarda sin espacios y en minúsculas. El token caduca a las 8 horas.

**Tests:**

- [ ] Registro correcto: 201, y la respuesta no incluye `password_hash`.
- [ ] Registro con `role: 'agent'`: se crea como `client`.
- [ ] Email repetido, también con mayúsculas: 409.
- [ ] Datos no válidos, o un objeto en lugar de un texto: 400.
- [ ] JSON mal formado: 400.
- [ ] Login correcto: 200. Email desconocido o contraseña incorrecta: 401 con el mismo mensaje.

## Paso 3. Crear y listar tickets

**Archivos:** `src/routes/tickets.ts`, `src/controllers/tickets.ts`, `tests/tickets.test.ts`.

**Deja listo:** `createTicket` y `listTickets`. Cada ticket: `{ id, title, description, status, clientName, agentId, agentName, createdAt }`, con los nombres obtenidos con `JOIN` en una sola consulta. Los más recientes van primero. `listTickets` devuelve páginas de 12: `{ tickets, total, page, totalPages }`.

**Tests:**

- [ ] Un cliente crea un ticket: 201 y `status: 'open'`.
- [ ] Título vacío, con solo espacios o de más de 120 caracteres: 400. Descripción vacía o de más de 2000: 400.
- [ ] Un agente intenta crear un ticket: 403. Sin token: 401.
- [ ] Un cliente solo ve los suyos y un agente los ve todos.
- [ ] `?status=open` filtra y `?status=otro` devuelve 400.
- [ ] Con 13 tickets, la primera página trae 12 y la segunda 1. `?page=abc` devuelve 400 y una página demasiado alta devuelve la última.
- [ ] La respuesta no incluye el email del cliente.

## Paso 4. Detalle y respuestas

**Deja listo:** `getTicket` (el ticket más `replies: { id, authorName, authorRole, text, createdAt }[]`, de la más antigua a la más nueva) y `createReply`.

**Tests:**

- [ ] El cliente ve su ticket con las respuestas en orden.
- [ ] Ticket ajeno, inexistente, con id `abc` o `99999999999`: 404.
- [ ] El cliente responde en el suyo: 201. En uno ajeno: 404.
- [ ] Un agente que no lo tiene asignado: 403.
- [ ] Responder a un ticket resuelto: 409. Texto vacío o de más de 2000 caracteres: 400.

## Paso 5. Asignar y cambiar el estado

**Deja listo:** `assignTicket` y `updateStatus`. La asignación se hace con un solo `UPDATE ... WHERE id = $2 AND agent_id IS NULL`. Así, si dos agentes pulsan a la vez, solo gana uno.

**Tests:**

- [ ] Un agente se asigna un ticket: 200 y `status: 'in_progress'`.
- [ ] Un segundo agente lo intenta: 409. Un cliente lo intenta: 403.
- [ ] El agente asignado lo resuelve y lo reabre. Otro agente recibe un 403.
- [ ] Un estado distinto de `in_progress` o `resolved`: 400.

## Paso 6. Datos de prueba

**Archivo:** `scripts/seed.ts`, con el comando `npm run db:seed`. Borra lo que hay y crea dos clientes, dos agentes y seis tickets en distintos estados. Se ejecuta a mano, y avisa de a qué base de datos se conecta antes de borrar.

- [ ] Ejecutarlo dos veces seguidas sin errores.
- [ ] Entrar con `cliente@resolta.dev` y con `agente@resolta.dev`.

## Paso 7. Front: registro, login y sesión

**Archivos:** `frontend/` con Vite, `src/api/client.ts`, `src/api/auth.ts`, `src/pages/Login.tsx`, `src/pages/Register.tsx`, `src/App.tsx`.

**Deja listo:** `request(path, options)`, que añade el token y, si recibe un 401 con la sesión iniciada, la borra y lleva al login. La URL del back viene de `VITE_API_URL`.

- [ ] Entrar, recargar sin perder la sesión y salir.
- [ ] Con un token caducado, volver al login.
- [ ] Botones para entrar como cliente o agente de prueba, y aviso de no escribir datos reales.
- [ ] Cada campo tiene su `label` y se puede usar todo con el teclado.

## Paso 8. Front: pantallas del cliente

**Archivos:** `src/api/tickets.ts`, `src/pages/Tickets.tsx`, `src/pages/NewTicket.tsx`, `src/pages/TicketDetail.tsx`.

- [ ] Crear un ticket, verlo en la lista, abrirlo y responder.
- [ ] Mensajes de carga, de lista vacía y de error.
- [ ] El botón de enviar se desactiva mientras se envía, para no duplicar.
- [ ] Se ve bien en el móvil.

## Paso 9. Front: pantallas del agente

- [ ] Filtrar por estado, asignarse un ticket, responder, resolver y reabrir.
- [ ] Si otro agente se ha adelantado, se muestra un aviso y se recarga el ticket.

## Paso 10. Test end-to-end y GitHub Actions

**Archivos:** `frontend/e2e/ticket.spec.ts`, `.github/workflows/ci.yml`.

- [ ] Recorrido completo del diseño en Playwright.
- [ ] CI en cada push, con un servicio de PostgreSQL: tipos, tests de la API y Playwright. Sin `schedule`.

## Paso 11. Despliegue

Antes de empezar se pide permiso para crear el repositorio en GitHub, el proyecto de Neon y los dos de Vercel.

- [ ] Neon con 0,25 CU fijo y suspensión automática.
- [ ] Dos proyectos en Vercel, `backend` y `frontend`, con sus variables.
- [ ] Hacer el recorrido completo en la web pública.
- [ ] Comprobar que Neon se duerme a los 5 minutos sin visitas.

## Paso 12. README y CV

- [ ] README con capturas, enlace, usuarios de prueba, arranque en local y decisiones.
- [ ] Entrada para el CV en español, inglés y catalán.
