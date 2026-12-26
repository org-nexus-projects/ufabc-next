# ADR 0002: AppContext carrega o estado de cada fluxo

## Contexto

Em `apps/core`, cada classe recebia o `globalTraceId` de um jeito: argumento
posicional, objeto de opções ou leitura do contexto da requisição. Quando ele
faltava, um novo era gerado no meio do fluxo. A maioria dos jobs era enfileirada
sem o trace, e não dava para seguir uma requisição até o último job.

## Decisão

- `AppContext` (`@/utils/context.js`) guarda somente o estado do fluxo, hoje o
  `globalTraceId`. Não guarda banco, logger, configuração nem clientes.
- O contexto nasce uma vez, no início do fluxo: em `request.context` para uma
  requisição, com `new AppContext(globalTraceId)` no início do handler de um job
  e com `new AppContext()` em tarefas do processo. Ninguém gera outro
  `globalTraceId` no meio do caminho.
- Serviços, repositórios e conectores têm o construtor
  `(context: AppContext)`. O que não pertence ao fluxo, como a sessão do Moodle,
  vai em um segundo argumento.
- Jobs são enfileirados com `new QueueConnector(context)`, que grava o
  `globalTraceId` no payload. Quem chama não o informa.
- `@next/queues` não conhece o `AppContext`. O handler recebe `globalTraceId` e
  `logger`, já com o trace, e cria o próprio contexto.
- Clientes únicos do processo ficam em um `ProcessSingleton`, registrado pelo
  plugin que os cria: `jobManager`, `s3Client` e `appConfig`. O `appConfig`
  guarda o mesmo objeto de `app.config`. Não valide o ambiente de novo com o
  schema Zod: a coerção dele transforma `USE_LOCALSTACK="false"` em `true`.
- O S3 tem um cliente por processo e um `S3Connector(context)` por fluxo. O log
  fica no conector, não em um middleware do cliente compartilhado.

Não há `context.db`: os models do Mongoose são globais e não existe transação
de ambiente para compartilhar.

## Consequências

- Os dispatches feitos dentro dos jobs ainda migram para o `QueueConnector`. Até
  lá, os argumentos `app` e `manager` dos handlers continuam funcionando, mas
  não devem ser usados em código novo.
- Jobs enfileirados sem `globalTraceId` continuam válidos e recebem um novo.
