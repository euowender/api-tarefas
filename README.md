# API de Tarefas

![Node.js](https://img.shields.io/badge/Node.js-%3E%3D20-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-5-000000?logo=fastify&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-better--sqlite3-003B57?logo=sqlite&logoColor=white)
![Vitest](https://img.shields.io/badge/Testes-Vitest-6E9F18?logo=vitest&logoColor=white)
![CI](https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?logo=github-actions&logoColor=white)

API REST de tarefas robusta e simples, construída com **Node.js + TypeScript + Fastify + SQLite**. Projeto de portfólio focado em boas práticas de backend: validação de entrada com Zod, autenticação por token Bearer, respostas de erro padronizadas, testes de integração sem subir porta e CI no GitHub Actions.

## Funcionalidades

- CRUD completo de tarefas (criar, listar, buscar, atualizar e deletar)
- Filtros na listagem: por `status` e busca textual (`busca`) no título e na descrição
- Validação de todos os payloads, parâmetros e query strings com **Zod** (erros `400` com detalhes por campo)
- Autenticação simples por **token Bearer** configurável via variável de ambiente
- Persistência em **SQLite** (`better-sqlite3`) com prepared statements — sem SQL injection por construção
- Respostas de erro padronizadas: `{ "erro": "...", "detalhes": [...] }`
- Rota pública `GET /health` para monitoramento
- **22 testes automatizados** com Vitest usando `fastify.inject` (sem abrir porta)
- CI no GitHub Actions: `npm ci` → typecheck → build → testes, em push e pull request

## Modelo de dados

| Campo          | Tipo                                  | Descrição                                             |
| -------------- | ------------------------------------- | ----------------------------------------------------- |
| `id`           | `number`                              | Identificador único (autoincremento)                  |
| `titulo`       | `string` (1–200 caracteres)           | Título da tarefa (obrigatório)                        |
| `descricao`    | `string` (até 2000 caracteres)        | Descrição opcional (padrão: `""`)                     |
| `status`       | `"pendente"` \| `"concluida"`         | Situação da tarefa (padrão: `"pendente"`)             |
| `prioridade`   | `"baixa"` \| `"media"` \| `"alta"`    | Prioridade (padrão: `"media"`)                        |
| `criadoEm`     | `string` (ISO 8601)                   | Data/hora de criação                                  |
| `atualizadoEm` | `string` (ISO 8601)                   | Data/hora da última atualização                       |

## Arquitetura

```
api-tarefas/
├── .github/workflows/ci.yml   # CI: typecheck + build + testes
├── src/
│   ├── app.ts                 # buildApp(): monta a aplicação sem abrir porta (testável)
│   ├── server.ts              # Ponto de entrada: listen() na porta configurada
│   ├── auth.ts                # Hook de autenticação Bearer
│   ├── db.ts                  # SQLite (better-sqlite3): schema + repositório de tarefas
│   ├── schemas.ts             # Schemas Zod de validação (payloads, query e params)
│   └── routes/
│       └── tarefas.ts         # Rotas REST de /tarefas
├── tests/
│   └── tarefas.test.ts        # Testes de integração com fastify.inject
├── .env.example               # Variáveis de ambiente documentadas
├── tsconfig.json              # TypeScript (typecheck de src + tests)
├── tsconfig.build.json        # TypeScript (build de produção, só src)
└── package.json
```

A separação entre `buildApp()` e `server.ts` é intencional: a aplicação pode ser instanciada em memória nos testes, sem rede e sem porta, o que torna a suíte rápida e determinística.

## Como rodar

Pré-requisito: **Node.js 20+** (testado com Node 22/24).

```bash
# 1. Instalar dependências
npm install

# 2. Criar o arquivo de ambiente a partir do exemplo
cp .env.example .env

# 3. Subir em modo desenvolvimento (hot reload com tsx)
npm run dev
```

A API sobe em `http://localhost:3000`. O banco SQLite é criado automaticamente em `./data/tarefas.db` (caminho configurável via `DATABASE_PATH`).

> Para carregar o `.env` no modo produção: `node --env-file=.env dist/server.js`. Em desenvolvimento, exporte as variáveis no shell ou ajuste os padrões em `src/server.ts` — o token padrão de desenvolvimento é `dev-token`.

### Produção

```bash
npm run build   # compila TypeScript para dist/
npm start       # node dist/server.js
```

## Autenticação

Todas as rotas `/tarefas` exigem o header:

```
Authorization: Bearer <API_TOKEN>
```

- O token esperado vem da variável `API_TOKEN` (padrão de desenvolvimento: `dev-token`).
- Sem token ou com token inválido, a API responde `401 { "erro": "Não autorizado", ... }`.
- `GET /health` é pública.

Em produção, defina um token longo e aleatório. Esta é uma autenticação propositalmente simples (adequada a um serviço interno/portfólio); para múltiplos usuários, o próximo passo natural seria JWT com usuários persistidos.

## Endpoints

### `GET /health` — público

```bash
curl http://localhost:3000/health
```

```json
{ "status": "ok", "timestamp": "2026-12-07T18:03:43.425Z" }
```

### `POST /tarefas` — criar tarefa

```bash
curl -X POST http://localhost:3000/tarefas \
  -H "Authorization: Bearer dev-token" \
  -H "Content-Type: application/json" \
  -d '{"titulo":"Estudar Fastify","descricao":"Ler a documentação de hooks","prioridade":"alta"}'
```

Resposta `201`:

```json
{
  "id": 1,
  "titulo": "Estudar Fastify",
  "descricao": "Ler a documentação de hooks",
  "status": "pendente",
  "prioridade": "alta",
  "criadoEm": "2026-12-07T18:03:43.456Z",
  "atualizadoEm": "2026-12-07T18:03:43.456Z"
}
```

### `GET /tarefas` — listar (com filtros)

```bash
# Todas
curl http://localhost:3000/tarefas -H "Authorization: Bearer dev-token"

# Por status: pendente | concluida
curl "http://localhost:3000/tarefas?status=pendente" -H "Authorization: Bearer dev-token"

# Busca textual no título e na descrição
curl "http://localhost:3000/tarefas?busca=fastify" -H "Authorization: Bearer dev-token"

# Filtros combinados
curl "http://localhost:3000/tarefas?status=concluida&busca=estudar" -H "Authorization: Bearer dev-token"
```

Resposta `200`:

```json
{ "tarefas": [ { "id": 1, "titulo": "Estudar Fastify", "...": "..." } ], "total": 1 }
```

### `GET /tarefas/:id` — buscar por id

```bash
curl http://localhost:3000/tarefas/1 -H "Authorization: Bearer dev-token"
```

### `PATCH /tarefas/:id` — atualizar (parcial)

```bash
curl -X PATCH http://localhost:3000/tarefas/1 \
  -H "Authorization: Bearer dev-token" \
  -H "Content-Type: application/json" \
  -d '{"status":"concluida"}'
```

Aceita qualquer combinação de `titulo`, `descricao`, `status` e `prioridade` (ao menos um campo é obrigatório). O campo `atualizadoEm` é renovado automaticamente.

### `DELETE /tarefas/:id` — deletar

```bash
curl -X DELETE http://localhost:3000/tarefas/1 -H "Authorization: Bearer dev-token"
```

Resposta `204 No Content`. Deletar um id inexistente retorna `404`.

### Erros

Todos os erros seguem o mesmo formato:

```json
{ "erro": "Dados inválidos", "detalhes": ["titulo: titulo é obrigatório"] }
```

| Código | Quando acontece                                             |
| ------ | ----------------------------------------------------------- |
| `400`  | Payload, query ou parâmetro inválido (validação Zod)        |
| `401`  | Token ausente ou inválido                                   |
| `404`  | Tarefa ou rota não encontrada                               |
| `500`  | Erro interno inesperado                                     |

## Testes

```bash
npm test          # vitest run (suíte completa)
npm run test:watch
npm run typecheck # tsc --noEmit (src + tests)
```

Os testes usam `fastify.inject` com banco SQLite em memória (`:memory:`), cobrindo: health, criação (com padrões e campos opcionais), listagem e filtros (`status`/`busca`), busca por id, atualização parcial, deleção, validação (`400`), autenticação (`401`), não encontrado (`404`) e rota desconhecida.

## Variáveis de ambiente

| Variável        | Padrão               | Descrição                                              |
| --------------- | -------------------- | ------------------------------------------------------ |
| `API_TOKEN`     | `dev-token`          | Token Bearer exigido nas rotas `/tarefas`              |
| `PORT`          | `3000`               | Porta HTTP do servidor                                 |
| `DATABASE_PATH` | `./data/tarefas.db`  | Arquivo SQLite (use `:memory:` apenas em testes)       |

## Decisões técnicas

- **Fastify** em vez de Express: performance, schema-first mindset, hooks de ciclo de vida bem definidos (usados aqui para autenticação) e `inject()` nativo, que viabiliza testes de integração sem porta.
- **SQLite com `better-sqlite3` (v12)**: API síncrona simples e binários pré-compilados para Node 20–24, sem etapa de compilação nativa no `npm install`. Para um serviço single-process, dispensa um servidor de banco separado mantendo transações e integridade reais. Todas as consultas usam prepared statements com parâmetros — nunca concatenação de strings.
- **Zod** como fonte única da verdade: os mesmos schemas validam a entrada em runtime e geram os tipos TypeScript (`z.infer`), eliminando divergência entre validação e tipagem.
- **`buildApp()` separado de `listen()`**: a aplicação é construída sem efeitos colaterais de rede, o que permite injetar banco em memória e token de teste, e reutilizar a app em outros contextos.
- **Erros padronizados** (`{ erro, detalhes? }`) em todas as rotas, incluindo JSON malformado e rotas desconhecidas, para o cliente tratar falhas de forma uniforme.
- **ESM + `NodeNext`**: projeto em ES Modules modernos, com imports explícitos (`.js`), compatível com o Node atual sem transpiladores em produção.
- **Dois tsconfigs**: `tsconfig.json` faz typecheck de `src` + `tests`; `tsconfig.build.json` compila só `src` para `dist/`, mantendo o artefato de produção limpo.

## Licença

MIT
