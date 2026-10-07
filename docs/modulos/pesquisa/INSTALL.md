# Install the Pesquisa module (version 1.16.0)

> This guide is also available in other languages: [Português](INSTALAR.md) and [Español](INSTALAR.es.md).

Spy on competitors and profiles in a single request: Meta Ad Library ads by keyword, by website or by page, Google keyword searches (with the pages read and a summary of what they have in common) and social media profiles (Instagram, TikTok, Facebook and YouTube), read by AI, with automatic updates and the patterns that work.

## Before you start

- The Clonador base package is already installed and opens in your browser at http://localhost:5310.
- This module needs core **1.9.0** or newer (the version in `package.json`).
- Keys it uses: OpenRouter, Apify, Jev (opcional). Paste each one in Settings, inside the app.
- The file you received is called `clonador-modulo-pesquisa-1.16.0.zip`. Keep it outside the project folder.
- The `pnpm modulo` command uses your terminal's language (Portuguese, English or Spanish). To change it, use `--idioma pt`, `--idioma en` or `--idioma es` (for example, `pnpm modulo listar --idioma en`), or set the `CLONADOR_IDIOMA` variable.

## Install automatically (recommended)

1. Open the terminal in the project folder (the folder with the `package.json`).
2. Run this (change the path to where you saved the zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-pesquisa-1.16.0.zip
```

3. The command checks the zip, copies the files to the right places and ends with a checklist. Every line must start with ✓. When everything works, the last line is: "Next step: restart the server (Ctrl+C and pnpm dev:all). The new tables are created automatically."
4. Restart the server: in the terminal where the app runs, press `Ctrl+C` and run `pnpm dev:all` again. The new database tables are created automatically on startup.

## Install manually (without the command)

The zip has the same folder structure as the project: every file is already in its final location. Just unzip it over the project folder, merging the folders.

1. Mac or Linux, in the project folder:

```bash
unzip -o ~/Downloads/clonador-modulo-pesquisa-1.16.0.zip -d .
```

   Windows (PowerShell), in the project folder:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-pesquisa-1.16.0.zip .
```

2. Restart the server (`Ctrl+C` and `pnpm dev:all`).
3. Run the check:

```bash
pnpm modulo verificar pesquisa
```

No Clonador core file is edited. The module only adds new files and plugs itself in: the server finds the module folder on startup, and the web app finds its `index.tsx` when it loads.

## How to confirm it worked

- In the terminal, `pnpm modulo verificar pesquisa` ends with "All good.".
- With the server running, `pnpm modulo verificar pesquisa --servidor http://127.0.0.1:3310` confirms that the server has already loaded the module.
- In the browser, the side menu now shows: **New request**, **Ads**, **Google**, **Social media**, **People and businesses**.
- It fills these slots in the app: `cabecalho`, `menu-rodape`. Where a "module not installed" notice used to appear, the feature now shows up.

## What changes in the database

The server applies these migrations automatically, in order (each one only once): `0001_pesquisa.sql`, `0002_sem_chave_cruzada.sql`, `0003_redes_e_agenda.sql`, `0004_buscas_google.sql`, `0005_etiquetas.sql`, `0006_varredura.sql`, `0007_pais_do_pedido.sql`, `0008_favoritas.sql`, `0009_modelo_de_pagina.sql`, `0010_captura_da_pagina.sql`, `0011_pedidos_sem_leitura.sql`. They only create new tables for the module. Your existing data is not erased.

## Where each file goes

Each file is already at its destination path: the zip and the project folder share the same structure. Below is what each folder is for.

**`apps/server/src/modulos/pesquisa/`**: Server: the module's entry point and what it does behind the scenes.

- `apps/server/src/modulos/pesquisa/acoes-anuncios.ts`
- `apps/server/src/modulos/pesquisa/acoes-comum.ts`
- `apps/server/src/modulos/pesquisa/acoes-google.ts`
- `apps/server/src/modulos/pesquisa/acoes-pedidos.ts`
- `apps/server/src/modulos/pesquisa/acoes.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/acompanhados.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/agenda.ts`
- `apps/server/src/modulos/pesquisa/anuncios-analise.ts`
- `apps/server/src/modulos/pesquisa/anuncios.test.ts`
- `apps/server/src/modulos/pesquisa/anuncios.ts`
- `apps/server/src/modulos/pesquisa/atualizacao.ts`
- `apps/server/src/modulos/pesquisa/captura-da-pagina.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/captura-da-pagina.ts`
- `apps/server/src/modulos/pesquisa/coleta.test.ts`
- `apps/server/src/modulos/pesquisa/coleta.ts`
- `apps/server/src/modulos/pesquisa/engajamento.test.ts`
- `apps/server/src/modulos/pesquisa/engajamento.ts`
- `apps/server/src/modulos/pesquisa/estado-jev.test.ts`
- `apps/server/src/modulos/pesquisa/estado-jev.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-chaves.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-chaves.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-conteudo.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-favoritas.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-favoritas.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-tipo.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-tipo.ts`
- `apps/server/src/modulos/pesquisa/etiquetas.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas.ts`
- `apps/server/src/modulos/pesquisa/favoritas.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/google-tipos.ts`
- `apps/server/src/modulos/pesquisa/google.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/google.test.ts`
- `apps/server/src/modulos/pesquisa/google.ts`
- `apps/server/src/modulos/pesquisa/index.ts`
- `apps/server/src/modulos/pesquisa/instrucao-de-escrita.ts`
- `apps/server/src/modulos/pesquisa/integracao.test.ts`
- `apps/server/src/modulos/pesquisa/jobs-por-projeto.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/json-da-resposta.ts`
- `apps/server/src/modulos/pesquisa/leitura-funda.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/modelo-pagina.test.ts`
- `apps/server/src/modulos/pesquisa/modelo-pagina.ts`
- `apps/server/src/modulos/pesquisa/nota.ts`
- `apps/server/src/modulos/pesquisa/pagina-leitura.test.ts`
- `apps/server/src/modulos/pesquisa/pagina-leitura.ts`
- `apps/server/src/modulos/pesquisa/perguntas-pagina.ts`
- `apps/server/src/modulos/pesquisa/precos-retroativos.ts`
- `apps/server/src/modulos/pesquisa/roteiro.test.ts`
- `apps/server/src/modulos/pesquisa/roteiro.ts`
- `apps/server/src/modulos/pesquisa/schema.ts`
- `apps/server/src/modulos/pesquisa/sintese.ts`

**`apps/server/src/modulos/pesquisa/i18n/`**: Languages: the module's text in Portuguese, English and Spanish.

- `apps/server/src/modulos/pesquisa/i18n/en.ts`
- `apps/server/src/modulos/pesquisa/i18n/es.ts`
- `apps/server/src/modulos/pesquisa/i18n/index.ts`
- `apps/server/src/modulos/pesquisa/i18n/pt.ts`

**`apps/server/src/modulos/pesquisa/jobs/`**: Server: background tasks that run from the queue.

- `apps/server/src/modulos/pesquisa/jobs/baixar-midia.ts`
- `apps/server/src/modulos/pesquisa/jobs/buscar-google.ts`
- `apps/server/src/modulos/pesquisa/jobs/classificar-etiquetas.ts`
- `apps/server/src/modulos/pesquisa/jobs/classificar-publicacao.ts`
- `apps/server/src/modulos/pesquisa/jobs/coletar-anuncios.ts`
- `apps/server/src/modulos/pesquisa/jobs/coletar-perfil.ts`
- `apps/server/src/modulos/pesquisa/jobs/custos-coleta.ts`
- `apps/server/src/modulos/pesquisa/jobs/gerar-modelo.ts`
- `apps/server/src/modulos/pesquisa/jobs/google-comum.ts`
- `apps/server/src/modulos/pesquisa/jobs/ler-publicacao.ts`
- `apps/server/src/modulos/pesquisa/jobs/notas.ts`
- `apps/server/src/modulos/pesquisa/jobs/paginas-google.ts`
- `apps/server/src/modulos/pesquisa/jobs/sintetizar-google.ts`

**`apps/server/src/modulos/pesquisa/migracoes/`**: Database: creates the module's tables. It runs automatically when the server starts.

- `apps/server/src/modulos/pesquisa/migracoes/0001_pesquisa.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0002_sem_chave_cruzada.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0003_redes_e_agenda.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0004_buscas_google.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0005_etiquetas.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0006_varredura.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0007_pais_do_pedido.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0008_favoritas.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0009_modelo_de_pagina.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0010_captura_da_pagina.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0011_pedidos_sem_leitura.sql`

**`apps/server/src/modulos/pesquisa/providers/`**: Server: talks to outside services (OpenRouter, Apify and the like).

- `apps/server/src/modulos/pesquisa/providers/apify-anuncios.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-google.test.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-google.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-instagram.ts`
- `apps/server/src/modulos/pesquisa/providers/leitor.test.ts`
- `apps/server/src/modulos/pesquisa/providers/leitor.ts`
- `apps/server/src/modulos/pesquisa/providers/leitura.test.ts`
- `apps/server/src/modulos/pesquisa/providers/leitura.ts`

**`apps/server/src/modulos/pesquisa/redes/`**: Server: the module's internal helpers.

- `apps/server/src/modulos/pesquisa/redes/facebook.ts`
- `apps/server/src/modulos/pesquisa/redes/index.ts`
- `apps/server/src/modulos/pesquisa/redes/instagram.ts`
- `apps/server/src/modulos/pesquisa/redes/redes.test.ts`
- `apps/server/src/modulos/pesquisa/redes/tiktok.ts`
- `apps/server/src/modulos/pesquisa/redes/tipos.ts`
- `apps/server/src/modulos/pesquisa/redes/util.ts`
- `apps/server/src/modulos/pesquisa/redes/youtube.ts`

**`apps/server/src/modulos/pesquisa/routes/`**: Server: the API endpoints, that is, what the screens request from the server.

- `apps/server/src/modulos/pesquisa/routes/acompanhados.ts`
- `apps/server/src/modulos/pesquisa/routes/analises.ts`
- `apps/server/src/modulos/pesquisa/routes/etiquetas-conteudo.ts`
- `apps/server/src/modulos/pesquisa/routes/etiquetas.ts`
- `apps/server/src/modulos/pesquisa/routes/google.ts`
- `apps/server/src/modulos/pesquisa/routes/pedidos.ts`
- `apps/server/src/modulos/pesquisa/routes/perfis.ts`

**`apps/server/src/modulos/pesquisa/scripts/`**: Server: support commands (import, maintenance).

- `apps/server/src/modulos/pesquisa/scripts/importar-local.ts`

**`apps/web/src/modulos/pesquisa/`**: Screen: the module's entry point (routes, menu and slots).

- `apps/web/src/modulos/pesquisa/index.tsx`

**`apps/web/src/modulos/pesquisa/components/`**: Screen: components used by the module's pages.

- `apps/web/src/modulos/pesquisa/components/acompanhado-card.tsx`
- `apps/web/src/modulos/pesquisa/components/adicionar-rede-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/agenda-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncio-card.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncio-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-blocos.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-grade.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-padroes.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-util.ts`
- `apps/web/src/modulos/pesquisa/components/atualizar-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/aviso-demonstracao.tsx`
- `apps/web/src/modulos/pesquisa/components/campo-quantidade.tsx`
- `apps/web/src/modulos/pesquisa/components/canal-card.tsx`
- `apps/web/src/modulos/pesquisa/components/como-funciona.tsx`
- `apps/web/src/modulos/pesquisa/components/cover.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-card.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-estrela.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-juntar-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-secoes.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-selo.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-tipo.tsx`
- `apps/web/src/modulos/pesquisa/components/filtro-etiquetas.tsx`
- `apps/web/src/modulos/pesquisa/components/format-icon.tsx`
- `apps/web/src/modulos/pesquisa/components/google-bloco-gasto.tsx`
- `apps/web/src/modulos/pesquisa/components/google-busca-card.tsx`
- `apps/web/src/modulos/pesquisa/components/google-captura.tsx`
- `apps/web/src/modulos/pesquisa/components/google-chip-pagina.tsx`
- `apps/web/src/modulos/pesquisa/components/google-filtro-paginas.tsx`
- `apps/web/src/modulos/pesquisa/components/google-modelo.tsx`
- `apps/web/src/modulos/pesquisa/components/google-pagina-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/google-paginas.tsx`
- `apps/web/src/modulos/pesquisa/components/google-painel.tsx`
- `apps/web/src/modulos/pesquisa/components/google-selo-ruido.tsx`
- `apps/web/src/modulos/pesquisa/components/google-selos.tsx`
- `apps/web/src/modulos/pesquisa/components/google-sintese.tsx`
- `apps/web/src/modulos/pesquisa/components/google-varrer.tsx`
- `apps/web/src/modulos/pesquisa/components/historico-lista.tsx`
- `apps/web/src/modulos/pesquisa/components/mix-panel.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-anuncios.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-custo.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-envio.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-google.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-onde.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-opcoes.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-pais.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-rascunhos.ts`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-redes.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-validacao.ts`
- `apps/web/src/modulos/pesquisa/components/pedido-card.tsx`
- `apps/web/src/modulos/pesquisa/components/pedido-estado.tsx`
- `apps/web/src/modulos/pesquisa/components/pedidos-recentes.tsx`
- `apps/web/src/modulos/pesquisa/components/perfil-card.tsx`
- `apps/web/src/modulos/pesquisa/components/post-card.tsx`
- `apps/web/src/modulos/pesquisa/components/post-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/publicacoes-da-conta.tsx`
- `apps/web/src/modulos/pesquisa/components/rede-icone.tsx`
- `apps/web/src/modulos/pesquisa/components/redirecionar-lista.tsx`
- `apps/web/src/modulos/pesquisa/components/seletor-de-rede.tsx`

**`apps/web/src/modulos/pesquisa/data/`**: Screen: the module's sample data.

- `apps/web/src/modulos/pesquisa/data/demo.ts`

**`apps/web/src/modulos/pesquisa/i18n/`**: Languages: the module's text in Portuguese, English and Spanish.

- `apps/web/src/modulos/pesquisa/i18n/en.ts`
- `apps/web/src/modulos/pesquisa/i18n/es.ts`
- `apps/web/src/modulos/pesquisa/i18n/pt.ts`

**`apps/web/src/modulos/pesquisa/lib/`**: Screen: the module's server requests, types and calculations.

- `apps/web/src/modulos/pesquisa/lib/analise.ts`
- `apps/web/src/modulos/pesquisa/lib/api-etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/api-google.ts`
- `apps/web/src/modulos/pesquisa/lib/api.ts`
- `apps/web/src/modulos/pesquisa/lib/bloqueio.ts`
- `apps/web/src/modulos/pesquisa/lib/etiquetas.test.ts`
- `apps/web/src/modulos/pesquisa/lib/etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/filtro-etiqueta.ts`
- `apps/web/src/modulos/pesquisa/lib/google-captura.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-captura.ts`
- `apps/web/src/modulos/pesquisa/lib/google-modelo.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-modelo.ts`
- `apps/web/src/modulos/pesquisa/lib/google-varredura.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-varredura.ts`
- `apps/web/src/modulos/pesquisa/lib/google.ts`
- `apps/web/src/modulos/pesquisa/lib/grupo-etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/novo-pedido.test.ts`
- `apps/web/src/modulos/pesquisa/lib/novo-pedido.ts`
- `apps/web/src/modulos/pesquisa/lib/queries.ts`
- `apps/web/src/modulos/pesquisa/lib/redes.test.ts`
- `apps/web/src/modulos/pesquisa/lib/redes.ts`
- `apps/web/src/modulos/pesquisa/lib/types.ts`

**`apps/web/src/modulos/pesquisa/pages/`**: Screen: the module's full pages.

- `apps/web/src/modulos/pesquisa/pages/acompanhado.tsx`
- `apps/web/src/modulos/pesquisa/pages/google.tsx`
- `apps/web/src/modulos/pesquisa/pages/novo.tsx`
- `apps/web/src/modulos/pesquisa/pages/perfil.tsx`
- `apps/web/src/modulos/pesquisa/pages/redes.tsx`

**`apps/web/src/modulos/pesquisa/pages/anuncios/`**: Screen: the module's full pages.

- `apps/web/src/modulos/pesquisa/pages/anuncios/index.tsx`
- `apps/web/src/modulos/pesquisa/pages/anuncios/pedido.tsx`

**`apps/web/src/modulos/pesquisa/pages/concorrentes/`**: Screen: the module's full pages.

- `apps/web/src/modulos/pesquisa/pages/concorrentes/concorrente.tsx`
- `apps/web/src/modulos/pesquisa/pages/concorrentes/google-busca.tsx`

**`apps/web/src/modulos/pesquisa/pages/etiquetas/`**: Screen: the module's full pages.

- `apps/web/src/modulos/pesquisa/pages/etiquetas/etiqueta.tsx`
- `apps/web/src/modulos/pesquisa/pages/etiquetas/index.tsx`

**`docs/modulos/pesquisa/`**: This documentation, in Portuguese, English and Spanish.

- `docs/modulos/pesquisa/INSTALAR.es.md`
- `docs/modulos/pesquisa/INSTALAR.md`
- `docs/modulos/pesquisa/INSTALL.md`

**`modulos/`**: The module's ID card: name, version and which modules it needs.

- `modulos/pesquisa.json`

**`modulos/arquivos/`**: The module's file list, with each file's fingerprint. The check command uses this list.

- `modulos/arquivos/pesquisa.json`

Total: 203 files.

## If something goes wrong

| What you see | What to do |
|---|---|
| `The module "pesquisa" needs the module ...` | Install the module the message asks for and run again. |
| `These files already exist and differ from the zip` | Someone edited the module's files. Run again with `--sobrescrever`: the installer keeps a copy of your files in `.clonador-backup`. |
| `pnpm modulo verificar pesquisa` shows ✗ on "file(s) missing" | Run the installer again with the same zip. It only restores what is missing. |
| The menu does not show the module | Restart the server and reload the page (Cmd+Shift+R). |

## Remove

```bash
pnpm modulo remover pesquisa
```

The command only deletes files that are unchanged since installation. The module's data stays in the database, so installing again brings everything back.
