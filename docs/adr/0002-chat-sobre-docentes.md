# ADR 0002: Chat sobre docentes na página de reviews

## Contexto

A página de reviews mostra, para cada docente, o resumo das avaliações gerado
por IA, a distribuição de conceitos dos alunos que usam o UFABC next e, quando
existe, o plano de ensino extraído do Moodle. Para responder perguntas como
"como é a avaliação?" ou "quando é a P1?", o aluno precisa ler e cruzar essas
informações sozinho.

O UFABC next já tem um serviço de IA, o TamanduAI (`lambda-gpt` em
`ufabc-next-ai`). Ele recebe chamadas do core pelo `AIProxyConnector`
(`NEXT_AGENT_URL`) e escolhe o caminho pelo campo `service` do corpo.

## Decisão

O portal ganha um chat em painel lateral direito na página de reviews. Ao
abrir o painel, o menu lateral recolhe; ao fechar, ele volta ao estado
anterior.

O core expõe `POST /v2/teachers/:teacherId/chat`. A responsabilidade fica
dividida assim:

- O **Next** decide quem pode usar o chat e quantas perguntas o aluno ainda
  tem no dia. Também monta o contexto acadêmico: nome do docente, resumo das
  avaliações, distribuição de conceitos e o plano de ensino mais recente da
  disciplina escolhida. Esse contexto vai para o TamanduAI junto com o
  histórico da conversa, com `service: "teacher-chat"`.
- O **TamanduAI** é dono de tudo que diz respeito ao modelo: prompt de
  sistema, versão do prompt, escolha do modelo, provedor e parâmetros de
  geração. Ele devolve só `{ "answer": "..." }`.

Regras de acesso e uso:

- **Liberação por permissão.** A rota exige `admin` ou `teacher-chat` em
  `User.permissions`, verificada pelo `permissionVerifyHook`. O portal esconde
  o botão e o painel de quem não tem a permissão. Assim o time testa em
  produção antes de abrir para todos.
- **Cota diária por aluno.** Fica no Redis, com reinício à meia-noite de
  Brasília e TTL de 26 h. O padrão é 20 perguntas (`CHAT_DAILY_LIMIT`). Se o
  TamanduAI falhar, a pergunta é devolvida à cota.
- **Limites do histórico.** A pergunta do aluno aceita até 500 caracteres e
  respostas anteriores voltam no histórico com até 2000. São no máximo 10
  mensagens, e a última precisa ser do aluno. O cliente não pode enviar
  mensagens `system`.
- **Nada persistido.** Conversas não são gravadas.
- **Logs só com metadados.** O core e o TamanduAI registram latência, número
  de mensagens e hash do usuário, nunca o texto da pergunta ou da resposta. O
  `AIProxyConnector` deixa de registrar o corpo das requisições e respostas.
- **Métricas no portal.** O portal envia ao Mixpanel os eventos
  `teacher_chat_*` (abriu, fechou, sugestão, enviou, respondeu, falhou), sem
  texto livre.

## Consequências

- A ordem de deploy é TamanduAI primeiro e core depois. Sem o service
  `teacher-chat` no TamanduAI, a rota responde 502 (`NEX0020`).
- Trocar modelo, prompt ou parâmetros não exige deploy do Next.
- Os testes de integração do core passam a usar uma base compartilhada em
  `apps/core/tests/setup.ts`, com um emulador do TamanduAI, geradores e um
  cliente que autentica por JWT. Os testes antigos continuam no formato
  anterior até serem migrados.
- Para liberar a um aluno, adicione `teacher-chat` às permissões dele. Ele
  precisa entrar de novo, porque as permissões vão no JWT.
- A avaliação de qualidade das respostas (casos de teste, comparação de
  modelos e custos) fica com o TamanduAI e com o card da funcionalidade, não
  neste repositório.
