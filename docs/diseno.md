# Resolta: diseño

Resolta es una app de tickets de soporte. Un cliente abre una incidencia y un agente la atiende hasta resolverla. El nombre es provisional ("resuelta" en catalán).

## Objetivo

Tener en el CV un proyecto propio con Node.js en el back-end, desplegado, con tests y fácil de explicar en una entrevista.

Estará terminado cuando alguien pueda abrir la web, entrar con un usuario de prueba y seguir un ticket desde que se abre hasta que se resuelve.

## Qué hace

| Acción | Cliente | Agente |
|---|---|---|
| Registrarse | Sí | No, se crea con el script de datos de prueba |
| Crear un ticket | Sí | No |
| Ver tickets | Solo los suyos | Todos, con filtro por estado |
| Asignarse un ticket | No | Sí, si no tiene agente |
| Responder | En los suyos | En los que tiene asignados |
| Cambiar el estado | No | En los que tiene asignados |

Reglas:

- Un ticket nace `open`. Al asignárselo un agente pasa a `in_progress`, y después ese agente puede marcarlo como `resolved` o reabrirlo.
- Un ticket resuelto no admite respuestas hasta que se reabre.
- Si dos agentes intentan asignarse el mismo ticket, el segundo recibe un 409.
- Si un cliente pide un ticket ajeno, recibe un 404, igual que si no existiera.
- El registro siempre crea clientes, aunque la petición incluya otro rol.

Queda fuera: IA, chat en tiempo real, archivos adjuntos, avisos por email, recuperación de contraseña y prioridades.

## Stack

| Parte | Tecnología | Motivo |
|---|---|---|
| Front-end | React, TypeScript, Vite, React Router | React es el framework de front que más aparece en las ofertas consultadas |
| Back-end | Node.js, Express, TypeScript | Falta un proyecto propio con Node en el CV |
| Base de datos | PostgreSQL, con SQL escrito a mano (`pg`) | Es la más usada en la encuesta de Stack Overflow de 2026 (58 %) y permite enseñar SQL |
| Acceso | JWT y bcryptjs | Suficiente para dos roles |
| Tests | Jest y Supertest en la API, Playwright en la web | Playwright añade los tests end-to-end que faltan en el CV |
| Entorno local | Docker Compose, solo para PostgreSQL | Mismo PostgreSQL en local y en los tests |
| CI | GitHub Actions | Pasa los tests en cada push |
| Despliegue | Vercel (front y back) y Neon | Solo consumen cuando hay visitas |

## Alternativas

1. **Express, PostgreSQL y React (elegida).** Cubre el hueco de Node con código que se puede explicar línea a línea.
2. **NestJS, Prisma y Next.js.** También se ven en ofertas, pero son tres herramientas nuevas a la vez y esconden buena parte de lo que pasa por debajo.
3. **Spring Boot y React.** Se pide mucho en banca y consultoría, pero SHELFY y SUKINEMA ya enseñan Java.

La primera idea era usar MongoDB. Se cambia por PostgreSQL porque aparece más en las ofertas y los datos (usuarios, tickets y respuestas) están relacionados entre sí.

## Estructura

```
Resolta/
  backend/
    src/
      index.ts          crea la app de Express y la exporta
      local.ts          arranca la app en local
      db.ts             conexión a PostgreSQL
      routes/           auth.ts, tickets.ts
      controllers/      auth.ts, tickets.ts
      middleware/       auth.ts (comprueba el token y el rol)
    sql/schema.sql
    scripts/seed.ts     usuarios y tickets de prueba
    tests/
  frontend/
    src/
      api/              llamadas al back
      pages/            Login, Register, Tickets, TicketDetail, NewTicket
      components/
    e2e/
  docker-compose.yml
```

Cliente y agente comparten las páginas `Tickets` y `TicketDetail`. Los botones de asignar y cambiar estado solo se muestran al agente, y el back vuelve a comprobar el permiso.

## Base de datos

**users**: `id`, `name`, `email` (único), `password_hash`, `role` (`client` o `agent`), `created_at`

**tickets**: `id`, `title`, `description`, `status` (`open`, `in_progress` o `resolved`), `client_id` → users, `agent_id` → users (puede ser nulo), `created_at`

**replies**: `id`, `ticket_id` → tickets, `author_id` → users, `text`, `created_at`

**login_attempts**: `id`, `email`, `ip`, `created_at`. Guarda los intentos de inicio de sesión fallidos

`role` y `status` llevan un `CHECK` con sus valores. Hay índices en `tickets.client_id` y `replies.ticket_id`.

## API

| Método y ruta | Quién | Qué hace |
|---|---|---|
| `GET /api/health` | Todos | Responde sin consultar la base de datos |
| `POST /api/auth/register` | Todos | Crea un cliente |
| `POST /api/auth/login` | Todos | Devuelve el token y los datos del usuario |
| `GET /api/tickets?status=&search=&page=` | Con sesión | Lista los tickets que le tocan, de 12 en 12. `search` busca en el asunto. El agente recibe también cuántos hay de cada estado |
| `POST /api/tickets` | Cliente | Crea un ticket |
| `GET /api/tickets/:id` | Con sesión | Ticket con sus respuestas |
| `POST /api/tickets/:id/replies` | Con sesión | Añade una respuesta |
| `PATCH /api/tickets/:id/assign` | Agente | Se asigna el ticket |
| `PATCH /api/tickets/:id/status` | Agente asignado | Lo resuelve o lo reabre |

Códigos de error: 400 datos no válidos, 401 sin sesión, 403 sin permiso, 404 no existe, 409 conflicto (email repetido, ticket ya asignado o ticket resuelto), 429 demasiados intentos (5 fallos de login en 15 minutos con el mismo email e IP), 500 error inesperado.

## Seguridad y errores

- Las consultas SQL usan parámetros (`$1`, `$2`), nunca texto concatenado.
- El back valida los datos de cada petición.
- Las operaciones que guardan o modifican datos van dentro de un try/catch.
- El front muestra mensajes propios, no los que devuelve el back.
- El token caduca a las 8 horas y se guarda en `localStorage`. Es sencillo, pero un script malicioso en la página podría leerlo. Una cookie `HttpOnly` lo evitaría a cambio de más configuración.
- Las credenciales van en `.env`, que está en `.gitignore`. El README explica qué variables hacen falta.
- El agente de prueba es público y ve todos los tickets. La web avisa de que no se escriban datos reales, y el agente ve el nombre de cada cliente, pero no su email.

## Despliegue y consumo

- Dos proyectos en Vercel desde el mismo repositorio, uno por carpeta.
- Neon con 0,25 CU fijo y suspensión automática a los 5 minutos.
- Sin tareas programadas, pings ni consultas periódicas desde el front.
- Tras un rato sin visitas, la primera carga tarda algo más mientras despierta la base de datos.

## Tests

- **API:** registro, login y cada regla de la sección "Qué hace", sobre todo los permisos.
- **Web:** un recorrido en Playwright. El cliente crea un ticket, el agente se lo asigna, responde y lo resuelve, y el cliente ve el resultado.

## Pasos

Un commit por paso, con los tests de la API dentro de su paso.

| Paso | Qué se hace | Cómo se comprueba |
|---|---|---|
| 1 | Repositorio, back con Express y TypeScript, Docker Compose, tablas | `/api/health` responde y las tablas existen |
| 2 | Registro y login con JWT | Tests de registro, email repetido y contraseña incorrecta |
| 3 | Crear y listar tickets | Un cliente no ve los tickets de otro |
| 4 | Detalle y respuestas | Pedir un ticket ajeno devuelve 404 |
| 5 | Asignar y cambiar estado | El segundo agente recibe un 409 |
| 6 | Script con datos de prueba | Se puede entrar como cliente y como agente |
| 7 | Front: registro, login y sesión | Se entra y se sale desde la web |
| 8 | Front: lista, creación y detalle de tickets | Un cliente crea un ticket y responde |
| 9 | Front: filtro, asignación y estado para el agente | El agente resuelve un ticket |
| 10 | Test con Playwright y GitHub Actions | Los tests pasan en GitHub |
| 11 | Despliegue en Vercel y Neon | El recorrido completo funciona en la web pública |
| 12 | README con capturas y entrada para el CV | Otra persona puede arrancar el proyecto siguiendo el README |
