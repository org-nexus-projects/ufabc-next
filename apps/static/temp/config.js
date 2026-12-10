// Configuração pública: URL que recebe POST e confirma a inscrição com { ok: true }.
// Vazio mantém o formulário indisponível, sem simular cadastros.
// TODO(camiseta): integrar o cadastro com o Notion do Next e enfileirar a
// confirmação pelo WhatsApp via Communications após gravar a inscrição.
window.NEXT_SHIRT_CONFIG = Object.freeze({ waitlistEndpoint: '' });
