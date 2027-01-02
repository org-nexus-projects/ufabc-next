// Hosts de prévia ficam desativados para não gravar no banco de produção.
const { hostname } = window.location;
const apiBase = ['localhost', '127.0.0.1'].includes(hostname)
  ? `http://${hostname}:5000`
  : ['ufabcnext.com', 'www.ufabcnext.com'].includes(hostname)
    ? 'https://api.v2.ufabcnext.com'
    : '';

window.NEXT_SHIRT_CONFIG = Object.freeze({
  waitlistEndpoint: apiBase ? `${apiBase}/public/campaigns/hack-the-future/lead` : '',
});
