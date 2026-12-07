import { createHash, timingSafeEqual } from "node:crypto";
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
 *
 * A comparação usa SHA-256 + `timingSafeEqual` para não vazar, pelo tempo
 * de resposta, quantos caracteres do token estão corretos. O esquema
 * "Bearer" é aceito sem diferenciar maiúsculas/minúsculas (RFC 9110).
 */
export const TOKEN_PADRAO_DEV = "dev-token";

function tokensIguais(recebido: string, esperado: string): boolean {
  const a = createHash("sha256").update(recebido).digest();
  const b = createHash("sha256").update(esperado).digest();
  return timingSafeEqual(a, b);
}

export function criarAuthHook(tokenEsperado: string) {
  return async function authHook(
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<void> {
    const header = request.headers.authorization;
    const match = header?.match(/^Bearer\s+(.+)$/i);

    if (!match) {
      await reply.code(401).send({
        erro: "Não autorizado",
        detalhes: ["Informe o header Authorization: Bearer <token>."],
      });
      return;
    }

    const token = match[1].trim();

    if (!token || !tokensIguais(token, tokenEsperado)) {
      await reply.code(401).send({
        erro: "Não autorizado",
        detalhes: ["Token inválido."],
      });
      return;
    }
  };
}
