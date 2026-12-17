# ADR 0002: Envio do histórico em PDF pelo portal

## Contexto

O histórico do aluno chega ao UFABC Next pela extensão: ela captura a sessão
do Sigaa, o `core` chama `POST /v2/students` no `ufabc-parser` e o parser
devolve os dados de forma assíncrona pelo webhook `student.synced`. O
`student-sync-processing` usa o `StudentSync` do RA para descobrir o login do
aluno e gravar o histórico.

Quando o Sigaa ou a extensão estão fora do ar, o aluno não tem como atualizar o
histórico. O `ufabc-parser` já aceita o PDF do histórico em
`POST /v2/students/sync/{login}` (multipart, campo `file`). Esse endpoint é
síncrono: responde `200` depois de processar o arquivo, com o resultado bruto
da extração, em um formato diferente do payload do webhook.

## Decisão

O portal oferece o envio do PDF na tela de histórico vazio. O `core` expõe
`POST /v2/students/history-document`, autenticado por JWT, que repassa o
arquivo ao parser e continua dependendo do webhook para gravar os dados.

- O login enviado ao parser é a parte local do e-mail institucional do JWT,
  sem domínio, como no restante do fluxo de sincronização.
- Usuários sem RA ou sem e-mail de um domínio da UFABC recebem `403`, para que
  contas diferentes não compartilhem o mesmo `StudentSync` nem o mesmo login.
- Só arquivos `application/pdf` de até 10 MB são aceitos. O limite fica na
  rota, sem alterar o limite global do `@fastify/multipart`.
- O `StudentSync` é criado (com o login no primeiro evento) e passa para
  `awaiting` **antes** da chamada ao parser. Como o parser só responde depois de
  processar, o webhook pode chegar antes da resposta; na ordem inversa, o
  handler sobrescreveria `completed` com `awaiting`.
- Qualquer falha na chamada marca o `StudentSync` como `failed`. `400` do
  parser vira `400` com mensagem para o aluno; `401` (chave do requisitante
  recusada) vira `503`.
- A rota responde `202 { status: 'processing' }` e o portal avisa que o
  histórico aparece em alguns minutos.

## Consequências

- O resultado síncrono do parser é descartado. Se o parser não emitir
  `student.synced` para envios em PDF, o histórico não é gravado; isso precisa
  ser confirmado em staging com um PDF real antes de liberar a funcionalidade.
- O PDF é fornecido pelo próprio aluno, ao contrário da sessão do Sigaa. A
  validação do conteúdo fica a cargo do parser.
- O portal não acompanha o processamento: depois do envio, o histórico só
  aparece ao recarregar a página.
- A opção aparece só para quem ainda não tem histórico. Quem já tem continua
  atualizando pela extensão.
