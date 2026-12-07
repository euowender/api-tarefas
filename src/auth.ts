import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * Autenticação simples por token Bearer.
 *
 * Todas as rotas de `/tarefas` exigem o header:
 *   Authorization: Bearer <API_TOKEN>
 *
 * O token esperado vem da variável de ambiente `API_TOKEN`.
 * Para desenvolvimento local, o padrão documentado é `dev-token`
 * (veja `.env.example`). Em produção, defina um valor longo e aleatório.
 */
export const TOKEN_PADRAO_DEV = "dev-token";

export function criarAuthHook(tokenEsperado: string) {
  return async function authHook(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const header = request.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
      await reply.code(401).send({
        erro: "Não autorizado",
        detalhes: "Informe o header Authorization: Bearer <token>.",
      });
      return;
    }

    const token = header.slice("Bearer ".length).trim();

    if (!token || token !== tokenEsperado) {
      await reply.code(401).send({
        erro: "Não autorizado",
        detalhes: "Token inválido.",
      });
      return;
    }
  };
}
