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
- Repositórios recebem somente o contexto e chamam o próprio model direto. Quem
  os instancia é o serviço.
- Jobs são enfileirados com `new QueueConnector(context)`, que grava o
  `globalTraceId` no payload. Quem chama não o informa.
- `@next/queues` não conhece o `AppContext`. O handler recebe `globalTraceId` e
  `logger`, já com o trace, e cria o próprio contexto.
- A configuração é validada uma vez, ao importar `Config` de `@/config.js`.
  Conectores e serviços leem `Config` direto; `app.config` é o mesmo objeto.
- Conectores HTTP estendem `BaseRequester` e chamam
  `super({ context, baseURL })`.
- Arquivos passam pelo `StorageConnector(context)`, que esconde o S3: quem chama
  informa a chave, não o bucket nem o cliente. O cliente S3 é um por processo.
- O `JobManager` do processo fica no `ProcessSingleton` `jobManager`, registrado
  pelo plugin que o cria.

Não há `context.db`: os models do Mongoose são globais e não existe transação
de ambiente para compartilhar.

## Consequências

- Os dispatches feitos dentro dos jobs ainda migram para o `QueueConnector`. Até
  lá, os argumentos `app` e `manager` dos handlers continuam funcionando, mas
  não devem ser usados em código novo.
- Jobs enfileirados sem `globalTraceId` continuam válidos e recebem um novo.
