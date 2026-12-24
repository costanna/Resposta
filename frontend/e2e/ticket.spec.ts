import { expect, test } from '@playwright/test'

test('un cliente crea un ticket y un agente lo resuelve', async ({ browser }) => {
  // Email y título únicos para poder repetir el test sin vaciar la base
  const now = Date.now()
  const email = `cliente-e2e-${now}@resolta.dev`
  const title = `No puedo abrir mi perfil ${now}`
  const replyText = 'Ya está arreglado, vuelve a probar.'

  // Cada contexto tiene su propia sesión
  const clientContext = await browser.newContext()
  const agentContext = await browser.newContext()
  const clientPage = await clientContext.newPage()
  const agentPage = await agentContext.newPage()

  await clientPage.goto('/register')
  await clientPage.getByLabel('Nombre').fill('Cliente de la prueba')
  await clientPage.getByLabel('Email').fill(email)
  await clientPage.getByLabel('Contraseña').fill('demo1234')
  await clientPage.getByRole('button', { name: 'Crear cuenta' }).click()

  await clientPage.getByRole('link', { name: 'Nuevo ticket' }).click()
  await clientPage.getByLabel('Asunto').fill(title)
  await clientPage.getByLabel('Descripción').fill('Al entrar en mi perfil la página se queda en blanco.')
  await clientPage.getByRole('button', { name: 'Crear ticket' }).click()
  await expect(clientPage.getByRole('heading', { name: title })).toBeVisible()

  await agentPage.goto('/login')
  await agentPage.getByRole('button', { name: 'Entrar como agente de prueba' }).click()
  await agentPage.getByLabel('Estado').selectOption({ label: 'Abierto' })
  await agentPage.getByRole('link', { name: title }).click()

  await agentPage.getByRole('button', { name: 'Asignármelo' }).click()
  await agentPage.getByLabel('Tu respuesta').fill(replyText)
  await agentPage.getByRole('button', { name: 'Enviar respuesta' }).click()
  await expect(agentPage.getByRole('listitem').filter({ hasText: replyText })).toBeVisible()
  await agentPage.getByRole('button', { name: 'Marcar como resuelto' }).click()
  await expect(agentPage.getByText('Resuelto', { exact: true })).toBeVisible()

  await clientPage.reload()
  await expect(clientPage.getByRole('listitem').filter({ hasText: replyText })).toBeVisible()
  await expect(clientPage.getByText('Resuelto', { exact: true })).toBeVisible()
  await expect(clientPage.getByText('Agente: Nuria Campos')).toBeVisible()
  await expect(clientPage.getByLabel('Tu respuesta')).toHaveCount(0)

  await clientContext.close()
  await agentContext.close()
})
