import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import type {
  AtualizarTarefaInput,
  CriarTarefaInput,
  ListarTarefasQuery,
  PrioridadeTarefa,
  StatusTarefa,
} from "./schemas.js";

/**
 * Camada de persistência com SQLite via `better-sqlite3`.
 *
 * Por que better-sqlite3? API síncrona e simples, binários pré-compilados
 * para as plataformas comuns e performance excelente para um serviço
 * single-process como este. Todas as consultas usam prepared statements
 * com parâmetros nomeados/posicionais — nunca interpolação de strings —
 * o que elimina SQL injection por construção.
 *
 * Em testes, passe `":memory:"` para um banco efêmero e isolado por suíte.
 */

export interface Tarefa {
  id: number;
  titulo: string;
  descricao: string;
  status: StatusTarefa;
  prioridade: PrioridadeTarefa;
  criadoEm: string;
  atualizadoEm: string;
}

interface TarefaRow {
  id: number;
  titulo: string;
  descricao: string;
  status: StatusTarefa;
  prioridade: PrioridadeTarefa;
  criado_em: string;
  atualizado_em: string;
}

function rowParaTarefa(row: TarefaRow): Tarefa {
  return {
    id: row.id,
    titulo: row.titulo,
    descricao: row.descricao,
    status: row.status,
    prioridade: row.prioridade,
    criadoEm: row.criado_em,
    atualizadoEm: row.atualizado_em,
  };
}

export interface TarefasRepository {
  listar(filtros: ListarTarefasQuery): { tarefas: Tarefa[]; total: number };
  buscarPorId(id: number): Tarefa | undefined;
  criar(input: CriarTarefaInput): Tarefa;
  atualizar(id: number, input: AtualizarTarefaInput): Tarefa | undefined;
  deletar(id: number): boolean;
  fechar(): void;
}

/** Escapa os curingas do LIKE (`%`, `_` e a própria barra) para busca literal. */
function escaparLike(termo: string): string {
  return termo.replace(/[\\%_]/g, (c) => `\\${c}`);
}

const ORDENACOES: Record<ListarTarefasQuery["ordenar"], string> = {
  recentes: "id DESC",
  antigas: "id ASC",
  prioridade:
    "CASE prioridade WHEN 'alta' THEN 0 WHEN 'media' THEN 1 ELSE 2 END ASC, id DESC",
  atualizacao: "atualizado_em DESC, id DESC",
};

export function criarBanco(databasePath: string): TarefasRepository {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(databasePath), { recursive: true });
  }

  const db = new Database(databasePath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS tarefas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      titulo TEXT NOT NULL,
      descricao TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'concluida')),
      prioridade TEXT NOT NULL DEFAULT 'media' CHECK (prioridade IN ('baixa', 'media', 'alta')),
      criado_em TEXT NOT NULL,
      atualizado_em TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tarefas_status ON tarefas(status);
  `);

  const stmtInserir = db.prepare(`
    INSERT INTO tarefas (titulo, descricao, status, prioridade, criado_em, atualizado_em)
    VALUES (@titulo, @descricao, 'pendente', @prioridade, @agora, @agora)
  `);

  const stmtBuscarPorId = db.prepare(`SELECT * FROM tarefas WHERE id = ?`);

  const stmtDeletar = db.prepare(`DELETE FROM tarefas WHERE id = ?`);

  return {
    listar(filtros) {
      const condicoes: string[] = [];
      const params: Record<string, string | number> = {};

      if (filtros.status) {
        condicoes.push("status = @status");
        params.status = filtros.status;
      }

      if (filtros.prioridade) {
        condicoes.push("prioridade = @prioridade");
        params.prioridade = filtros.prioridade;
      }

      if (filtros.busca) {
        // ESCAPE '\' + termo escapado: "%" e "_" da busca são literais,
        // não curingas (buscar "%" não pode retornar todas as tarefas).
        condicoes.push(
          "(titulo LIKE @busca ESCAPE '\\' OR descricao LIKE @busca ESCAPE '\\')",
        );
        params.busca = `%${escaparLike(filtros.busca)}%`;
      }

      const where = condicoes.length > 0 ? `WHERE ${condicoes.join(" AND ")}` : "";

      const totalRow = db
        .prepare(`SELECT COUNT(*) AS total FROM tarefas ${where}`)
        .get(params) as { total: number };

      const offset = (filtros.pagina - 1) * filtros.limite;
      const rows = db
        .prepare(
          `SELECT * FROM tarefas ${where} ORDER BY ${ORDENACOES[filtros.ordenar]} LIMIT @limite OFFSET @offset`,
        )
        .all({ ...params, limite: filtros.limite, offset }) as TarefaRow[];

      return { tarefas: rows.map(rowParaTarefa), total: totalRow.total };
    },

    buscarPorId(id) {
      const row = stmtBuscarPorId.get(id) as TarefaRow | undefined;
      return row ? rowParaTarefa(row) : undefined;
    },

    criar(input) {
      const agora = new Date().toISOString();
      const resultado = stmtInserir.run({
        titulo: input.titulo,
        descricao: input.descricao ?? "",
        prioridade: input.prioridade ?? "media",
        agora,
      });

      const criada = stmtBuscarPorId.get(
        Number(resultado.lastInsertRowid),
      ) as TarefaRow;
      return rowParaTarefa(criada);
    },

    atualizar(id, input) {
      const existente = stmtBuscarPorId.get(id) as TarefaRow | undefined;
      if (!existente) return undefined;

      const agora = new Date().toISOString();
      db.prepare(
        `UPDATE tarefas
         SET titulo = @titulo,
             descricao = @descricao,
             status = @status,
             prioridade = @prioridade,
             atualizado_em = @agora
         WHERE id = @id`,
      ).run({
        id,
        titulo: input.titulo ?? existente.titulo,
        descricao: input.descricao ?? existente.descricao,
        status: input.status ?? existente.status,
        prioridade: input.prioridade ?? existente.prioridade,
        agora,
      });

      const atualizada = stmtBuscarPorId.get(id) as TarefaRow;
      return rowParaTarefa(atualizada);
    },

    deletar(id) {
      return stmtDeletar.run(id).changes > 0;
    },

    fechar() {
      db.close();
    },
  };
}
