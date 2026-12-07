import Fastify, { type FastifyInstance } from "fastify";
import { criarAuthHook, TOKEN_PADRAO_DEV } from "./auth.js";
import { criarBanco } from "./db.js";
import { tarefasRoutes } from "./routes/tarefas.js";

export interface BuildAppOptions {
  /** Caminho do SQLite. Use ":memory:" em testes. Padrão: env DATABASE_PATH. */
  databasePath?: string;
  /** Token Bearer esperado. Padrão: env API_TOKEN ou "dev-token". */
  apiToken?: string;
  /** Ativa o logger do Fastify. Padrão: false (true em `server.ts`). */
  logger?: boolean;
}

/**
 * Constrói a aplicação Fastify sem abrir porta.
 *
 * Separar `buildApp()` de `listen()` é o que permite testar a API inteira
 * com `app.inject()` (sem rede, sem porta, rápido e determinístico)
 * e também reutilizar a app em outros contextos.
 */
export function buildApp(options: BuildAppOptions = {}): FastifyInstance {
  const databasePath =
    options.databasePath ?? process.env.DATABASE_PATH ?? "./data/tarefas.db";
  const apiToken =
    options.apiToken ?? process.env.API_TOKEN ?? TOKEN_PADRAO_DEV;

  const app = Fastify({ logger: options.logger ?? false });
  const repo = criarBanco(databasePath);

  // Fecha a conexão do SQLite junto com a aplicação (importante em testes).
  app.addHook("onClose", async () => {
    repo.fechar();
  });

  // Erros do cliente (4xx: JSON malformado, corpo grande demais, tipo de
  // conteúdo não suportado etc.) mantêm o código original e seguem o
  // formato padrão; só falhas inesperadas viram 500.
  const MENSAGENS_4XX: Record<number, string> = {
    400: "Requisição inválida",
    413: "Corpo da requisição muito grande",
    415: "Tipo de conteúdo não suportado",
  };

  app.setErrorHandler((error, _request, reply) => {
    const err = error as { statusCode?: number; message?: string };
    const status = err.statusCode ?? 500;

    if (status >= 400 && status < 500) {
      return reply.code(status).send({
        erro: MENSAGENS_4XX[status] ?? "Erro na requisição",
        detalhes: [err.message ?? "Requisição inválida"],
      });
    }

    app.log.error(error);
    return reply.code(500).send({ erro: "Erro interno do servidor" });
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send({ erro: "Rota não encontrada" });
  });

  // Rota pública de saúde — útil para load balancers e monitoramento.
  app.get("/health", async (_request, reply) => {
    return reply.code(200).send({
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  });

  // Rotas protegidas: o hook de auth vale apenas dentro deste contexto.
  app.register(async (contextoProtegido) => {
    contextoProtegido.addHook("preHandler", criarAuthHook(apiToken));
    await contextoProtegido.register(tarefasRoutes, { repo });
  });

  return app;
}
