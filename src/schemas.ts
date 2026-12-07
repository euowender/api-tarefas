import { z } from "zod";

/**
 * Schemas de validação (Zod) — fonte única da verdade para os payloads da API.
 * Qualquer entrada inválida é rejeitada com HTTP 400 antes de tocar o banco.
 *
 * Todos os objetos usam `.strict()`: campos desconhecidos são rejeitados
 * (400) em vez de ignorados silenciosamente, o que evita que um cliente
 * acredite ter enviado um campo que a API descartou.
 */

export const statusSchema = z.enum(["pendente", "concluida"]);
export const prioridadeSchema = z.enum(["baixa", "media", "alta"]);

export type StatusTarefa = z.infer<typeof statusSchema>;
export type PrioridadeTarefa = z.infer<typeof prioridadeSchema>;

/** POST /tarefas */
export const criarTarefaSchema = z
  .object({
    titulo: z
      .string({ required_error: "titulo é obrigatório" })
      .trim()
      .min(1, "titulo não pode ser vazio")
      .max(200, "titulo deve ter no máximo 200 caracteres"),
    descricao: z
      .string()
      .trim()
      .max(2000, "descricao deve ter no máximo 2000 caracteres")
      .optional()
      .default(""),
    prioridade: prioridadeSchema.optional().default("media"),
  })
  .strict();

export type CriarTarefaInput = z.infer<typeof criarTarefaSchema>;

/** PATCH /tarefas/:id — todos os campos opcionais, mas ao menos um é exigido. */
export const atualizarTarefaSchema = z
  .object({
    titulo: z
      .string()
      .trim()
      .min(1, "titulo não pode ser vazio")
      .max(200, "titulo deve ter no máximo 200 caracteres")
      .optional(),
    descricao: z
      .string()
      .trim()
      .max(2000, "descricao deve ter no máximo 2000 caracteres")
      .optional(),
    status: statusSchema.optional(),
    prioridade: prioridadeSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "informe ao menos um campo para atualizar",
  });

export type AtualizarTarefaInput = z.infer<typeof atualizarTarefaSchema>;

/** Ordenações aceitas na listagem. */
export const ordenacaoSchema = z.enum([
  "recentes",
  "antigas",
  "prioridade",
  "atualizacao",
]);

export type OrdenacaoTarefas = z.infer<typeof ordenacaoSchema>;

/**
 * Query string de GET /tarefas.
 *
 * Paginação: `pagina` (a partir de 1) e `limite` (1–100, padrão 20).
 * O limite máximo protege a API de listagens ilimitadas.
 */
export const listarTarefasQuerySchema = z
  .object({
    status: statusSchema.optional(),
    prioridade: prioridadeSchema.optional(),
    busca: z.string().trim().max(200).optional(),
    ordenar: ordenacaoSchema.optional().default("recentes"),
    pagina: z.coerce
      .number({ invalid_type_error: "pagina deve ser um número" })
      .int("pagina deve ser um número inteiro")
      .min(1, "pagina deve ser maior ou igual a 1")
      .optional()
      .default(1),
    limite: z.coerce
      .number({ invalid_type_error: "limite deve ser um número" })
      .int("limite deve ser um número inteiro")
      .min(1, "limite deve ser maior ou igual a 1")
      .max(100, "limite deve ser no máximo 100")
      .optional()
      .default(20),
  })
  .strict();

export type ListarTarefasQuery = z.infer<typeof listarTarefasQuerySchema>;

/** Parâmetro :id das rotas /tarefas/:id */
export const tarefaParamsSchema = z.object({
  id: z.coerce
    .number({ invalid_type_error: "id deve ser um número" })
    .int("id deve ser um número inteiro")
    .positive("id deve ser positivo"),
});

/** Formata os erros do Zod em uma lista legível para o campo `detalhes`. */
export function formatarErrosZod(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const caminho = issue.path.length > 0 ? issue.path.join(".") : "corpo";
    return `${caminho}: ${issue.message}`;
  });
}
