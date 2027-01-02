# ADR 0003: Postgres entra no core uma entidade por vez

## Contexto

O `apps/core` guarda tudo no MongoDB. As relações entre entidades não têm chave
estrangeira e uma operação que altera várias coleções pode parar na metade.
Trocar o banco inteiro de uma vez pararia o desenvolvimento e não teria volta
simples.

## Decisão

- Cada entidade migra sozinha do MongoDB para o Postgres. Em qualquer momento,
  uma entidade tem um único banco de origem: não há escrita dupla nem consulta
  que junte os dois bancos.
- As tabelas ficam no schema `next`. O arquivo `database.sql`, na raiz, é a
  definição das tabelas e pode ser executado mais de uma vez. O schema do
  Drizzle em `apps/core/src/db/schemas` acompanha esse arquivo.
- O acesso usa `better-drizzle` sobre `postgres.js`, em `@/db/client.js`.
- Tabelas têm `id bigint` interno. Entidades expostas têm também uma chave
  `<entidade>_key char(36)`, gerada pelo core.
- `mongo_id` guarda o id antigo somente nas entidades que documentos ainda no
  MongoDB referenciam. A coluna sai quando o último deles migrar.
- O parser é a origem de disciplinas, professores e históricos. `origin_key`
  guarda a chave do parser; a chave `<entidade>_key` continua sendo do core. O
  MongoDB só completa o que o parser não tem.
- Os dados são estruturados em colunas e relações, sem documentos em `jsonb`.
  Estados, tipos, campus, turno e curso são tabelas com `enumerator`. O período
  letivo é uma linha de `tenants`. O RA é texto.
- Repositórios de entidades migradas usam `this.db`, que lê `context.db`.
- Uma transação começa com `@Transactional()` em um método de serviço. Dentro
  dela, `context.db` é a transação, e todo repositório criado a partir do
  contexto participa. Uma transação aninhada é um savepoint.

Esta decisão altera o ADR 0002 em um ponto: `AppContext` passa a expor `db`. Ele
é um getter e não guarda o cliente. Models do Mongoose continuam sendo chamados
direto e não participam dessas transações.

## Consequências

- Uma transação não desfaz escritas no MongoDB, jobs enfileirados nem chamadas
  HTTP. Jobs são enfileirados depois do commit.
- Enquanto a migração durar, o core depende dos dois bancos.
- O índice TTL do MongoDB não existe no Postgres. Entidades que expiram precisam
  de um job de limpeza.
- O `better-drizzle` aceita somente uma versão do `drizzle-orm`, hoje a
  `1.0.0-rc.4`. Os dois são atualizados juntos.
