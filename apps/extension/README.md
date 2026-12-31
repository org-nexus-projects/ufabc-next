# Browser extension

`apps/extension` é a extensão WXT que integra funcionalidades do UFABC Next a sistemas da UFABC.

## Desenvolvimento local

Node.js `^24` e pnpm `^10` são requisitos do workspace.

Na raiz do repositório:

```sh
pnpm --filter @next/extension dev
pnpm --filter @next/extension dev:firefox
```

O WXT abre um navegador com a extensão carregada e mantém hot reload durante o desenvolvimento.

Backend: https://github.com/ufabc-next/ufabc-next-backend

### Como publicar?

O deploy é automatizado via GitHub Actions (`.github/workflows/release-extension.yml`).

1. Faça o merge das mudanças na `main`.
2. Em https://github.com/org-nexus-projects/ufabc-next/actions/workflows/release-extension.yml, clique em "Run workflow" e escolha `patch`, `minor` ou `major`.

O workflow calcula a próxima versão a partir da última tag `extension-vX.Y.Z`, faz o build, cria a tag e a GitHub Release com o zip e envia para a Chrome Web Store.

Marque `dryRun` para fazer o build e validar as credenciais da loja sem publicar.

A versão publicada fica na tag. O `version` do `package.json` é sempre `0.0.0`.

Se o envio para a loja falhar, use "Re-run failed jobs" para tentar de novo com a mesma versão.
