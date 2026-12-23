import bcrypt from 'bcryptjs';
import { Pool, PoolClient } from 'pg';

const PASSWORD = 'demo1234';

const insertUser = async (client: PoolClient, name: string, email: string, passwordHash: string, role: string) => {
  const result = await client.query(
    'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [name, email, passwordHash, role]
  );
  return result.rows[0].id;
};

const insertData = async (client: PoolClient) => {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  const lauraId = await insertUser(client, 'Laura Vidal', 'cliente@resolta.dev', passwordHash, 'client');
  const marcId = await insertUser(client, 'Marc Soler', 'cliente2@resolta.dev', passwordHash, 'client');
  const nuriaId = await insertUser(client, 'Nuria Campos', 'agente@resolta.dev', passwordHash, 'agent');
  const ivanId = await insertUser(client, 'Iván Torres', 'agente2@resolta.dev', passwordHash, 'agent');

  const tickets = [
    {
      title: 'No puedo descargar la factura de noviembre',
      description: 'Al pulsar en "Descargar" se abre una página en blanco. Las facturas de otros meses sí se descargan.',
      status: 'open',
      clientId: lauraId,
      agentId: null,
      hoursAgo: 5,
      replies: [],
    },
    {
      title: 'Quiero cambiar el email de facturación',
      description: 'Las facturas llegan a una dirección antigua de la empresa y necesito que se envíen a la nueva.',
      status: 'open',
      clientId: marcId,
      agentId: null,
      hoursAgo: 20,
      replies: [],
    },
    {
      title: 'El correo para restablecer la contraseña no llega',
      description: 'Lo he pedido tres veces desde esta mañana y no aparece ni en la carpeta de spam.',
      status: 'in_progress',
      clientId: lauraId,
      agentId: nuriaId,
      hoursAgo: 30,
      replies: [
        { authorId: nuriaId, text: 'Hola, Laura. Estoy revisando el registro de envíos. ¿Usas un correo de empresa?', hoursAgo: 28 },
        { authorId: lauraId, text: 'Sí, es el del trabajo. Puede que tenga un filtro.', hoursAgo: 26 },
        { authorId: nuriaId, text: 'El servidor de tu empresa rechaza el mensaje. Pide a informática que permita nuestro dominio.', hoursAgo: 24 },
      ],
    },
    {
      title: 'La aplicación se cierra al adjuntar una foto',
      description: 'En el móvil, al elegir una foto de la galería, la aplicación se cierra sin mostrar ningún aviso.',
      status: 'in_progress',
      clientId: marcId,
      agentId: ivanId,
      hoursAgo: 48,
      replies: [
        { authorId: ivanId, text: 'Hola, Marc. ¿Qué modelo de móvil tienes y cuánto ocupa la foto?', hoursAgo: 45 },
        { authorId: marcId, text: 'Es un Android de hace cuatro años. La foto ocupa unos 12 MB.', hoursAgo: 40 },
      ],
    },
    {
      title: 'Me han cobrado dos veces la cuota',
      description: 'En el extracto del banco aparecen dos cargos iguales de la cuota de este mes.',
      status: 'resolved',
      clientId: lauraId,
      agentId: ivanId,
      hoursAgo: 96,
      replies: [
        { authorId: ivanId, text: 'Hola, Laura. He comprobado el cargo duplicado y ya he pedido la devolución.', hoursAgo: 93 },
        { authorId: lauraId, text: 'Ya me ha llegado el dinero. Gracias.', hoursAgo: 50 },
      ],
    },
    {
      title: 'No veo a un compañero en el equipo',
      description: 'Invité a un compañero la semana pasada y sigue sin salir en la lista de miembros.',
      status: 'resolved',
      clientId: marcId,
      agentId: nuriaId,
      hoursAgo: 144,
      replies: [
        { authorId: nuriaId, text: 'Hola, Marc. La invitación había caducado. Te acabo de enviar otra.', hoursAgo: 140 },
        { authorId: marcId, text: 'La ha aceptado y ya aparece en la lista.', hoursAgo: 120 },
      ],
    },
  ];

  for (const ticket of tickets) {
    const result = await client.query(
      `INSERT INTO tickets (title, description, status, client_id, agent_id, created_at)
       VALUES ($1, $2, $3, $4, $5, now() - $6 * interval '1 hour') RETURNING id`,
      [ticket.title, ticket.description, ticket.status, ticket.clientId, ticket.agentId, ticket.hoursAgo]
    );
    const ticketId = result.rows[0].id;

    for (const reply of ticket.replies) {
      await client.query(
        `INSERT INTO replies (ticket_id, author_id, text, created_at)
         VALUES ($1, $2, $3, now() - $4 * interval '1 hour')`,
        [ticketId, reply.authorId, reply.text, reply.hoursAgo]
      );
    }
  }
};

const seed = async () => {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });

  try {
    const url = new URL(process.env.DATABASE_URL as string);
    const databaseName = url.pathname.slice(1);
    console.log(`Se van a borrar los datos de la base "${databaseName}" en ${url.host}`);

    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      await client.query('TRUNCATE users, tickets, replies RESTART IDENTITY CASCADE');
      await insertData(client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    console.log(`Datos de prueba creados. Contraseña de todos: ${PASSWORD}`);
    console.log('Clientes: cliente@resolta.dev y cliente2@resolta.dev');
    console.log('Agentes: agente@resolta.dev y agente2@resolta.dev');
  } catch (error: any) {
    // No se muestra el error entero: si la URL está mal escrita, incluiría la contraseña
    console.error(error.code, error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
};

seed();
