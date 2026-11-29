# Migração revisada de propriedade acadêmica

O script não descobre proprietários. Ele aplica um manifesto revisado com IDs
exatos e referência de evidência para cada grupo de documentos. `user_ras`, RA
atual, nome, timestamps e semestre não são evidência suficiente isoladamente.
Conteúdo já sobrescrito precisa de recuperação ou nova coleta confiável.

## Preparação

1. Garantir backup, replica set e parser com o contrato do ADR 0002.
2. Pausar escritores antigos e preparar evidências fora do repositório público.
3. Separar documentos inequívocos dos ambíguos. Não incluir ambíguos no manifesto.
4. Executar simulação, revisar contagens e então aplicar o mesmo arquivo.
5. Implantar API e clientes em conjunto. Eventos antigos ficam pendentes;
   não são reaplicados buscando dono por RA. Fazer nova coleta autenticada.

O manifesto tem esta estrutura (IDs e valores abaixo são sintéticos):

```json
{
  "entries": [{
    "userId": "000000000000000000000001",
    "ra": "111",
    "evidenceRef": "review-example",
    "records": [{
      "collection": "enrollments",
      "id": "000000000000000000000002"
    }],
    "commentIds": [],
    "releaseCurrentRa": false
  }]
}
```

Coleções aceitas: `alunos`, `enrollments`, `histories`, `historiesgraduations`.
`validFrom`/`validTo` são opcionais, em ISO UTC; omitir quando desconhecidos.
Por padrão, cada entrada representa uma ocorrência histórica distinta. Documentos atribuídos
recebem vínculo encerrado e `active = false`; não são reativados. `commentIds`
somente inclui autoria comprovada separadamente e exige matrícula da mesma
identidade. Documentos já atribuídos a outro vínculo não podem ser movidos.

### Continuidade na próxima sincronização

Quando a revisão comprovar que os registros pertencem à ocorrência que será
sincronizada, usar `continueOnNextSync: true` **antes da nova coleta**. Essa opção
cria um vínculo `pending`, sem alterar o RA ou o vínculo atual da conta. Exige
ausência de vínculo atual ou pendente e não pode ser combinada com `validTo` ou
`releaseCurrentRa`. Só uma entrada por conta pode solicitar continuidade.

Cada registro dessa entrada precisa de `recordKey` revisada, exatamente no formato
usado pelo parser e pelos jobs (strings JSON compactas, sem espaços adicionais):

- `alunos`: período, por exemplo `2026:2`.
- `enrollments`: `["2025","1","class","CODIGO_EXATO_DA_TURMA"]`; sem turma,
  `["2025","1","subject","CODIGO_EXATO_DA_DISCIPLINA"]`.
- `histories` e `historiesgraduations`: `["nome do curso em minúsculas","2025"]`,
  com a grade retornada pelo parser (string vazia quando ausente).

Não inferir códigos por nomes aproximados. Chaves duplicadas na mesma coleção
abortam o lote; revisar duplicidades antes de migrar. Uma coleta verificada,
solicitada após a migração para essa identidade e RA, confirma o vínculo pendente.
Os upserts reutilizam os IDs existentes e preservam comentários e coeficientes
anteriores. Apenas registros coletados são reativados. Se outro RA for confirmado
primeiro, o vínculo pendente é encerrado; retornar ao RA cria outra ocorrência.
Vínculos históricos encerrados nunca são reabertos por essa opção.

Manifestos históricos já aplicados não podem ser convertidos em continuidade
mudando o arquivo: isso tentaria substituir propriedade existente e é rejeitado.
Preparar a continuidade durante a revisão inicial, antes de aplicar o manifesto.

Para liberar um RA atualmente contestado, usar entrada revisada para seu titular
anterior com `releaseCurrentRa: true`, o RA esperado e `expectedCurrentBindingId`
com o ID exato do vínculo atual revisado (`null` para conta legada sem vínculo).
Isso encerra o vínculo
atual correspondente, desativa seus dados e limpa a projeção na conta. Não
transfere nenhum registro. Depois, uma nova sincronização pode confirmar outro
titular. RA e ID do vínculo protegem contra alterações desde a revisão, inclusive
retorno ao mesmo RA em outra ocorrência. A liberação é executada uma única vez
por entrada: repetir o mesmo manifesto não encerra vínculos verificados depois.

## Execução

Defina `MONGODB_CONNECTION_URL` no ambiente por um mecanismo local seguro.
Não coloque credenciais nem o manifesto real no repositório ou em logs públicos.
Execute de `apps/core`:

```sh
pnpm exec tsx src/scripts/migrate-academic-ownership.ts /caminho/manifesto.json
pnpm exec tsx src/scripts/migrate-academic-ownership.ts /caminho/manifesto.json --apply
```

O primeiro comando não grava. O segundo valida e aplica em uma transação.
IDs repetidos, intervalos inválidos, RA divergente, documentos inexistentes e
tentativas de substituir propriedade abortam o lote inteiro. O mesmo manifesto
é idempotente. O relatório imprime somente digest e contagens.

Dividir volumes grandes em lotes revisados, dentro do limite operacional de uma
transação. Preservar os manifestos e suas evidências em armazenamento privado
de auditoria. IDs e datas de validade não são inferidos pelo script.

Validar em ambiente de teste antes da produção: proprietário anterior conserva
acesso, novo titular não vê seus registros, jobs antigos não reativam dados e
contas sem identidade não recebem fallback por RA. Os índices obrigatórios são
criados pela API antes de aceitar requisições; duplicidades impedem inicialização.
