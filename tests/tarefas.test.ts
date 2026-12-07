import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";

/**
 * Testes de integração da API usando `fastify.inject`:
 * nenhuma porta é aberta e nenhum servidor real sobe.
 * O banco é `:memory:`, isolado e descartado ao fim da suíte.
 */

const TOKEN = "test-token";
const auth = { authorization: `Bearer ${TOKEN}` };

let app: FastifyInstance;

beforeAll(async () => {
  app = buildApp({ databasePath: ":memory:", apiToken: TOKEN });
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

async function criarTarefa(payload: Record<string, unknown>) {
  return app.inject({
    method: "POST",
    url: "/tarefas",
    headers: auth,
    payload,
  });
}

describe("GET /health", () => {
  it("responde 200 sem autenticação", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(typeof body.timestamp).toBe("string");
  });
});

describe("autenticação", () => {
  it("retorna 401 sem token", async () => {
    const res = await app.inject({ method: "GET", url: "/tarefas" });

    expect(res.statusCode).toBe(401);
    expect(res.json().erro).toBe("Não autorizado");
  });

  it("retorna 401 com token inválido", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/tarefas",
      headers: { authorization: "Bearer token-errado" },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json().erro).toBe("Não autorizado");
  });

  it("retorna 401 sem o prefixo Bearer", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/tarefas",
      headers: { authorization: TOKEN },
    });

    expect(res.statusCode).toBe(401);
  });
});

describe("POST /tarefas", () => {
  it("cria uma tarefa com valores padrão e retorna 201", async () => {
    const res = await criarTarefa({ titulo: "Estudar Fastify" });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.id).toBeGreaterThan(0);
    expect(body.titulo).toBe("Estudar Fastify");
    expect(body.descricao).toBe("");
    expect(body.status).toBe("pendente");
    expect(body.prioridade).toBe("media");
    expect(body.criadoEm).toBeTruthy();
    expect(body.atualizadoEm).toBe(body.criadoEm);
  });

  it("cria uma tarefa com descrição e prioridade", async () => {
    const res = await criarTarefa({
      titulo: "Publicar portfólio",
      descricao: "Subir o repositório no GitHub",
      prioridade: "alta",
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.descricao).toBe("Subir o repositório no GitHub");
    expect(body.prioridade).toBe("alta");
  });

  it("retorna 400 quando o título está ausente", async () => {
    const res = await criarTarefa({ descricao: "sem título" });

    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.erro).toBe("Dados inválidos");
    expect(Array.isArray(body.detalhes)).toBe(true);
  });

  it("retorna 400 quando o título é vazio", async () => {
    const res = await criarTarefa({ titulo: "   " });

    expect(res.statusCode).toBe(400);
  });

  it("retorna 400 com prioridade inválida", async () => {
    const res = await criarTarefa({ titulo: "Teste", prioridade: "urgente" });

    expect(res.statusCode).toBe(400);
    expect(res.json().erro).toBe("Dados inválidos");
  });
});

describe("GET /tarefas", () => {
  it("lista as tarefas criadas com total", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/tarefas",
      headers: auth,
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.total).toBeGreaterThanOrEqual(2);
    expect(body.tarefas).toHaveLength(body.total);
  });

  it("filtra por status", async () => {
    const criada = await criarTarefa({ titulo: "Tarefa para concluir" });
    const id = criada.json().id;

    await app.inject({
      method: "PATCH",
      url: `/tarefas/${id}`,
      headers: auth,
      payload: { status: "concluida" },
    });

    const res = await app.inject({
      method: "GET",
      url: "/tarefas?status=concluida",
      headers: auth,
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.tarefas.length).toBeGreaterThanOrEqual(1);
    expect(
      body.tarefas.every((t: { status: string }) => t.status === "concluida"),
    ).toBe(true);
  });

  it("filtra por busca no título e na descrição", async () => {
    await criarTarefa({
      titulo: "Comprar café",
      descricao: "Grãos para o escritório",
    });

    const porTitulo = await app.inject({
      method: "GET",
      url: "/tarefas?busca=café",
      headers: auth,
    });
    expect(porTitulo.json().total).toBe(1);

    const porDescricao = await app.inject({
      method: "GET",
      url: "/tarefas?busca=escritório",
      headers: auth,
    });
    expect(porDescricao.json().total).toBe(1);
  });

  it("retorna 400 com status inválido na query", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/tarefas?status=arquivada",
      headers: auth,
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("GET /tarefas/:id", () => {
  it("busca uma tarefa existente", async () => {
    const criada = await criarTarefa({ titulo: "Buscar por id" });
    const id = criada.json().id;

    const res = await app.inject({
      method: "GET",
      url: `/tarefas/${id}`,
      headers: auth,
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().titulo).toBe("Buscar por id");
  });

  it("retorna 404 para id inexistente", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/tarefas/999999",
      headers: auth,
    });

    expect(res.statusCode).toBe(404);
    expect(res.json().erro).toBe("Tarefa não encontrada");
  });

  it("retorna 400 para id não numérico", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/tarefas/abc",
      headers: auth,
    });

    expect(res.statusCode).toBe(400);
  });
});

describe("PATCH /tarefas/:id", () => {
  it("atualiza campos e o atualizadoEm", async () => {
    const criada = await criarTarefa({ titulo: "Antes" });
    const original = criada.json();

    const res = await app.inject({
      method: "PATCH",
      url: `/tarefas/${original.id}`,
      headers: auth,
      payload: { titulo: "Depois", status: "concluida", prioridade: "baixa" },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.titulo).toBe("Depois");
    expect(body.status).toBe("concluida");
    expect(body.prioridade).toBe("baixa");
    expect(body.criadoEm).toBe(original.criadoEm);
    expect(body.atualizadoEm >= original.atualizadoEm).toBe(true);
  });

  it("retorna 400 com corpo vazio", async () => {
    const criada = await criarTarefa({ titulo: "Patch vazio" });
    const id = criada.json().id;

    const res = await app.inject({
      method: "PATCH",
      url: `/tarefas/${id}`,
      headers: auth,
      payload: {},
    });

    expect(res.statusCode).toBe(400);
  });

  it("retorna 404 ao atualizar id inexistente", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/tarefas/999999",
      headers: auth,
      payload: { titulo: "Nada" },
    });

    expect(res.statusCode).toBe(404);
  });
});

describe("DELETE /tarefas/:id", () => {
  it("deleta e retorna 204; depois a busca retorna 404", async () => {
    const criada = await criarTarefa({ titulo: "Para deletar" });
    const id = criada.json().id;

    const res = await app.inject({
      method: "DELETE",
      url: `/tarefas/${id}`,
      headers: auth,
    });
    expect(res.statusCode).toBe(204);

    const busca = await app.inject({
      method: "GET",
      url: `/tarefas/${id}`,
      headers: auth,
    });
    expect(busca.statusCode).toBe(404);
  });

  it("retorna 404 ao deletar id inexistente", async () => {
    const res = await app.inject({
      method: "DELETE",
      url: "/tarefas/999999",
      headers: auth,
    });

    expect(res.statusCode).toBe(404);
  });
});

describe("paginação, filtros e ordenação", () => {
  it("pagina os resultados e informa total/totalPaginas", async () => {
    for (let i = 1; i <= 5; i++) {
      await criarTarefa({ titulo: `Paginada ${i}` });
    }

    const pagina1 = await app.inject({
      method: "GET",
      url: "/tarefas?busca=Paginada&limite=2&pagina=1&ordenar=antigas",
      headers: auth,
    });
    expect(pagina1.statusCode).toBe(200);
    const corpo1 = pagina1.json();
    expect(corpo1.total).toBe(5);
    expect(corpo1.totalPaginas).toBe(3);
    expect(corpo1.pagina).toBe(1);
    expect(corpo1.limite).toBe(2);
    expect(corpo1.tarefas.map((t: { titulo: string }) => t.titulo)).toEqual([
      "Paginada 1",
      "Paginada 2",
    ]);

    const pagina3 = await app.inject({
      method: "GET",
      url: "/tarefas?busca=Paginada&limite=2&pagina=3&ordenar=antigas",
      headers: auth,
    });
    expect(pagina3.json().tarefas).toHaveLength(1);

    const alem = await app.inject({
      method: "GET",
      url: "/tarefas?busca=Paginada&limite=2&pagina=99",
      headers: auth,
    });
    expect(alem.statusCode).toBe(200);
    expect(alem.json().tarefas).toEqual([]);
    expect(alem.json().total).toBe(5);
  });

  it("rejeita pagina/limite fora dos limites razoáveis", async () => {
    for (const url of [
      "/tarefas?pagina=0",
      "/tarefas?pagina=abc",
      "/tarefas?limite=0",
      "/tarefas?limite=101",
      "/tarefas?limite=1.5",
    ]) {
      const res = await app.inject({ method: "GET", url, headers: auth });
      expect(res.statusCode, url).toBe(400);
    }
  });

  it("filtra por prioridade e ordena por prioridade", async () => {
    await criarTarefa({ titulo: "Ordenável baixa", prioridade: "baixa" });
    await criarTarefa({ titulo: "Ordenável alta", prioridade: "alta" });

    const soAlta = await app.inject({
      method: "GET",
      url: "/tarefas?prioridade=alta&busca=Ordenável",
      headers: auth,
    });
    expect(soAlta.json().total).toBe(1);
    expect(soAlta.json().tarefas[0].prioridade).toBe("alta");

    const ordenadas = await app.inject({
      method: "GET",
      url: "/tarefas?busca=Ordenável&ordenar=prioridade",
      headers: auth,
    });
    expect(
      ordenadas.json().tarefas.map((t: { prioridade: string }) => t.prioridade),
    ).toEqual(["alta", "baixa"]);
  });

  it("busca trata % e _ como literais, não curingas", async () => {
    await criarTarefa({ titulo: "Meta 100% atingida" });
    await criarTarefa({ titulo: "Meta 1000 atingida" });

    const res = await app.inject({
      method: "GET",
      url: "/tarefas?busca=100%25",
      headers: auth,
    });
    expect(res.json().total).toBe(1);
    expect(res.json().tarefas[0].titulo).toBe("Meta 100% atingida");
  });
});

describe("validação estrita e erros do cliente", () => {
  it("rejeita campo desconhecido no POST (400)", async () => {
    const res = await criarTarefa({ titulo: "Com campo extra", status: "concluida" });
    expect(res.statusCode).toBe(400);
  });

  it("rejeita campo desconhecido no PATCH (400)", async () => {
    const criada = await criarTarefa({ titulo: "Patch estrito" });
    const res = await app.inject({
      method: "PATCH",
      url: `/tarefas/${criada.json().id}`,
      headers: auth,
      payload: { dono: "ninguém" },
    });
    expect(res.statusCode).toBe(400);
  });

  it("rejeita parâmetro de consulta desconhecido (400)", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/tarefas?statuz=pendente",
      headers: auth,
    });
    expect(res.statusCode).toBe(400);
  });

  it("JSON malformado retorna 400 padronizado", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/tarefas",
      headers: { ...auth, "content-type": "application/json" },
      payload: "{invalido",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().erro).toBe("Requisição inválida");
    expect(Array.isArray(res.json().detalhes)).toBe(true);
  });

  it("tipo de conteúdo não suportado retorna 415 padronizado (não 500)", async () => {
    const res = await app.inject({
      method: "POST",
      url: "/tarefas",
      headers: { ...auth, "content-type": "application/xml" },
      payload: "<tarefa><titulo>Teste</titulo></tarefa>",
    });
    expect(res.statusCode).toBe(415);
    expect(res.json().erro).toBe("Tipo de conteúdo não suportado");
  });

  it("401 traz detalhes como lista e aceita o esquema bearer em minúsculas", async () => {
    const semToken = await app.inject({ method: "GET", url: "/tarefas" });
    expect(Array.isArray(semToken.json().detalhes)).toBe(true);

    const minusculo = await app.inject({
      method: "GET",
      url: "/tarefas",
      headers: { authorization: `bearer ${TOKEN}` },
    });
    expect(minusculo.statusCode).toBe(200);
  });
});

describe("rotas desconhecidas", () => {
  it("retorna 404 padronizado", async () => {
    const res = await app.inject({ method: "GET", url: "/nao-existe" });

    expect(res.statusCode).toBe(404);
    expect(res.json().erro).toBe("Rota não encontrada");
  });
});
