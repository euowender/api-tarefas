import type { FastifyInstance } from "fastify";
import type { TarefasRepository } from "../db.js";
import {
  atualizarTarefaSchema,
  criarTarefaSchema,
  formatarErrosZod,
  listarTarefasQuerySchema,
  tarefaParamsSchema,
} from "../schemas.js";

/**
 * Rotas de tarefas. Todas são registradas dentro de um contexto
 * protegido pelo hook de autenticação (veja `app.ts`).
 *
 * Contrato de erros (padronizado em toda a API):
 *   { "erro": "mensagem", "detalhes": [...] }
 */
export async function tarefasRoutes(
  app: FastifyInstance,
  opts: { repo: TarefasRepository },
): Promise<void> {
  const { repo } = opts;

  // GET /tarefas?status=&prioridade=&busca=&ordenar=&pagina=&limite=
  app.get("/tarefas", async (request, reply) => {
    const query = listarTarefasQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.code(400).send({
        erro: "Parâmetros de consulta inválidos",
        detalhes: formatarErrosZod(query.error),
      });
    }

    const { pagina, limite } = query.data;
    const { tarefas, total } = repo.listar(query.data);
    return reply.code(200).send({
      tarefas,
      total,
      pagina,
      limite,
      totalPaginas: total === 0 ? 0 : Math.ceil(total / limite),
    });
  });

  // POST /tarefas
  app.post("/tarefas", async (request, reply) => {
    const body = criarTarefaSchema.safeParse(request.body);
    if (!body.success) {
      return reply.code(400).send({
        erro: "Dados inválidos",
        detalhes: formatarErrosZod(body.error),
      });
    }

    const tarefa = repo.criar(body.data);
    return reply.code(201).send(tarefa);
  });

  // GET /tarefas/:id
  app.get("/tarefas/:id", async (request, reply) => {
    const params = tarefaParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        erro: "Parâmetro inválido",
        detalhes: formatarErrosZod(params.error),
      });
    }

    const tarefa = repo.buscarPorId(params.data.id);
    if (!tarefa) {
      return reply.code(404).send({ erro: "Tarefa não encontrada" });
    }

    return reply.code(200).send(tarefa);
  });

  // PATCH /tarefas/:id
  app.patch("/tarefas/:id", async (request, reply) => {
    const params = tarefaParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        erro: "Parâmetro inválido",
        detalhes: formatarErrosZod(params.error),
      });
    }

    const body = atualizarTarefaSchema.safeParse(request.body);
    if (!body.success) {
      return reply.code(400).send({
        erro: "Dados inválidos",
        detalhes: formatarErrosZod(body.error),
      });
    }

    const atualizada = repo.atualizar(params.data.id, body.data);
    if (!atualizada) {
      return reply.code(404).send({ erro: "Tarefa não encontrada" });
    }

    return reply.code(200).send(atualizada);
  });

  // DELETE /tarefas/:id
  app.delete("/tarefas/:id", async (request, reply) => {
    const params = tarefaParamsSchema.safeParse(request.params);
    if (!params.success) {
      return reply.code(400).send({
        erro: "Parâmetro inválido",
        detalhes: formatarErrosZod(params.error),
      });
    }

    const removida = repo.deletar(params.data.id);
    if (!removida) {
      return reply.code(404).send({ erro: "Tarefa não encontrada" });
    }

    return reply.code(204).send();
  });
}
