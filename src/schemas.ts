import { z } from "zod";

/**
 * Schemas de validação (Zod) — fonte única da verdade para os payloads da API.
 * Qualquer entrada inválida é rejeitada com HTTP 400 antes de tocar o banco.
 */

export const statusSchema = z.enum(["pendente", "concluida"]);
export const prioridadeSchema = z.enum(["baixa", "media", "alta"]);

export type StatusTarefa = z.infer<typeof statusSchema>;
export type PrioridadeTarefa = z.infer<typeof prioridadeSchema>;

/** POST /tarefas */
export const criarTarefaSchema = z.object({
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
});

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
  .refine((data) => Object.keys(data).length > 0, {
    message: "informe ao menos um campo para atualizar",
  });

export type AtualizarTarefaInput = z.infer<typeof atualizarTarefaSchema>;

/** Query string de GET /tarefas */
export const listarTarefasQuerySchema = z.object({
  status: statusSchema.optional(),
  busca: z.string().trim().max(200).optional(),
});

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
