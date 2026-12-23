db.campaigns.createIndex({ slug: 1 }, { unique: true });
db.campaign_leads.createIndex({ campaign: 1, whatsapp: 1 }, { unique: true });
db.campaign_leads.createIndex(
  { createdAt: 1 },
  { partialFilterExpression: { confirmationStatus: 'pending_request' } }
);

db.campaigns.updateOne(
  { slug: 'hack-the-future' },
  {
    $setOnInsert: {
      name: 'Hack the Future',
      status: 'active',
      confirmationMessage: `Camisa Next | Inscrição confirmada

Oi, eu sou o Ping, o assistente virtual da Fundação Nexus!

Você está oficialmente na lista de espera da camiseta Hack the Future - uma edição comemorativa de apenas 30 peças numeradas.

Além de garantir uma peça exclusiva, essa campanha ajuda a tirar o Nexus do papel: uma organização sem fins lucrativos que está nascendo na UFABC para impulsionar tecnologia, inovação e empreendedorismo na comunidade universitária.

Assim que a pré-venda abrir, alguém da equipe do Nexus vai te chamar pelo whatsapp para confirmar seu interesse e seguir com o pedido. O pagamento será via Pix para a conta do Next (e vale lembrar: estar na lista é gratuito e não garante a reserva).

Conheça mais sobre o Nexus: https://fundacaonexus.com/tour-guiado
Detalhes da camiseta e medidas: https://ufabcnext.com/camiseta`,
    },
  },
  { upsert: true }
);
