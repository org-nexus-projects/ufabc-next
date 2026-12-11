# Hack the Future

O módulo registra o formulário em `POST /public/campaigns/hack-the-future/lead` e a exportação em `GET /backoffice/campaigns/hack-the-future/leads.csv`. O CSV exige um token do portal com permissão de administrador.

A campanha fica ativa por padrão. O Core cria `campaign_leads` e seus índices ao registrar as rotas. O índice único por campanha e WhatsApp precisa estar pronto antes de aceitar cadastros.

Os jobs de WhatsApp são registrados apenas no Core de produção (`NODE_ENV=prod`) quando `COMMUNICATIONS_URL` aponta para a URL base HTTPS do Communications. O conector usa o caminho `POST /v2/messages/direct`. Os pedidos usam o `INTERNAL_TOKEN` já configurado no Core, que deve ter o mesmo valor no Communications. O formulário pode gravar cadastros com o envio desativado.

O job inicia no máximo uma tentativa a cada 2 minutos e recupera confirmações adiadas por limite de envio. Durante as primeiras 24 horas, consulta os recibos dos envios incertos. Confirmações sem recibo `sent` continuam com status `uncertain` no CSV, sem reenvio automático.

Para encerrar a campanha, configure `HACK_THE_FUTURE_ENABLED=false` e reinicie todas as instâncias do Core. As rotas deixam de ser registradas, assim como os workers. Os cadastros continuam disponíveis no MongoDB e os dados da fila seguem no Redis conforme suas próprias regras de retenção. Se for desativar apenas o envio, remova `COMMUNICATIONS_URL` do Core e reinicie-o antes de desligar o módulo no Communications.

Para remover o código, retire a campanha da [composição dos plugins opcionais](../optional.ts) e remova esta pasta, que inclui a [suíte de integração](tests/integration/campaign-leads.spec.ts). Os links da landing e do portal são gerenciados separadamente. [Contexto da página pública](../../../../static/temp/AGENTS.md)
