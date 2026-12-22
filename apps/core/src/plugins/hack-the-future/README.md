# Hack the Future

O módulo registra o formulário em `POST /public/campaigns/hack-the-future/lead` e a exportação em `GET /backoffice/campaigns/hack-the-future/leads.csv`. O CSV exige um token do portal com permissão de administrador.

A campanha fica ativa por padrão. O modelo Mongoose usa a coleção `campaign_leads` com `autoIndex` habilitado. Confira o índice único de campanha e WhatsApp antes de abrir inscrições.

## Confirmação pelo WhatsApp

O Core salva o lead em MongoDB, tenta despachar `request-campaign-lead-confirmation` para o BullMQ e responde 201. Uma inscrição repetida retorna 200. O sucesso do formulário confirma apenas a inscrição.

- `pending` indica que o Core ainda não recebeu confirmação de aceite. O job usa a chave `shirt-confirmation-<id do lead>` e tem até cinco tentativas no BullMQ, com backoff exponencial a partir de 30 segundos. A cada minuto, `campaign_lead_confirmation_recovery` republica o job de leads pendentes criados há pelo menos cinco minutos sem `whatsappRequestExhaustedAt`. Ao esgotar as tentativas, o worker grava esse campo e conserva o status `pending`. O Retry manual pelo Bull Board continua disponível. O despacho usa a mesma chave de deduplicação da rota.
- `queued` indica que o Communications assumiu o envio. O Core recebe as atualizações por webhook.
- `manual_review` indica que o envio precisa de revisão manual. O webhook coloca o lead nesse estado e preenche `whatsappReviewAt`. Um resultado final posterior limpa a sinalização.
- `sent` exige o ID da mensagem e uma confirmação positiva do WhatsApp registrada pelo Communications. A leitura é independente.
- `failed` indica falha comprovada antes do envio.

Configure `COMMUNICATIONS_URL` no Core e `NEXT_URL` no Communications com as URLs base dos serviços. Ambos usam o mesmo `INTERNAL_TOKEN` no cabeçalho `x-internal-token`. O Core usa `POST /v2/messages/direct` para solicitar o envio. O Communications publica `communications.direct_message.status_change` em `POST /internal/communications/events`. A campanha localiza o lead por `data.idempotencyKey` e aplica o evento em uma única atualização, se o `eventKey` ainda não foi aplicado e o `occurredAt` for mais recente que o último evento aplicado ao lead. Eventos repetidos, fora de ordem ou sem lead correspondente recebem 200. Mantenha os workers ativos nos dois serviços.

Antes de encerrar a campanha, drene os envios e webhooks no Communications. Desabilitar o Core não cancela os envios já aceitos. Depois, configure `HACK_THE_FUTURE_ENABLED=false` e reinicie todas as instâncias do Core. As rotas e os workers da campanha deixam de ser registrados. O endpoint de eventos continua ativo e confirma os eventos da campanha sem gravá-los. Os cadastros continuam disponíveis no MongoDB e os dados da fila seguem no Redis conforme suas próprias regras de retenção.

Para remover o código, retire a campanha da [composição dos plugins opcionais](../optional.ts) e remova esta pasta, que inclui a [suíte de integração](tests/integration/campaign-leads.spec.ts). Os links da landing e do portal são gerenciados separadamente. [Contexto da página pública](../../../../static/temp/AGENTS.md)
