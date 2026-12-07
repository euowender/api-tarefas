import { buildApp } from "./app.js";

/**
 * Ponto de entrada do servidor.
 *
 * Configuração via variáveis de ambiente (veja `.env.example`):
 *   PORT          — porta HTTP (padrão: 3000)
 *   API_TOKEN     — token Bearer das rotas /tarefas (padrão dev: dev-token)
 *   DATABASE_PATH — arquivo SQLite (padrão: ./data/tarefas.db)
 *
 * Para carregar um arquivo `.env` em desenvolvimento, rode com:
 *   node --env-file=.env dist/server.js
 * ou exporte as variáveis no shell antes de `npm run dev`.
 */
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`PORT inválida: "${process.env.PORT}". Use um inteiro entre 1 e 65535.`);
  process.exit(1);
}
const host = process.env.HOST ?? "0.0.0.0";

const app = buildApp({ logger: true });

if (!process.env.API_TOKEN) {
  app.log.warn(
    "API_TOKEN não definida: usando o token padrão de desenvolvimento (dev-token). Defina API_TOKEN em produção.",
  );
}

try {
  const endereco = await app.listen({ port, host });
  app.log.info(`API de tarefas ouvindo em ${endereco}`);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
