# Install the Meu gosto module (version 1.3.1)

> This guide is also available in other languages: [Português](INSTALAR.md) and [Español](INSTALAR.es.md).

Upload the activity file Instagram itself generates (the JSON zip) and see a portrait of what you consume: formats, topics, openings, hashtags and the accounts that weigh the most, separating the people you know from the ones you want to study. Send the accounts of interest to Social media and People and businesses with one click, collecting nothing. Reading followers and classifying the content are optional, show the cost first and only run on your click.

## Before you start

- The Clonador base package is already installed and opens in your browser at http://localhost:5310.
- This module needs: **Pesquisa**. To see what is already installed, run `pnpm modulo listar`.
- The **Pesquisa** module must be in version **1.15.1** or newer. If yours is older, install its new zip first.
- This module needs core **1.9.0** or newer (the version in `package.json`).
- Keys it uses: Apify (opcional), Jev (opcional). Paste each one in Settings, inside the app.
- The file you received is called `clonador-modulo-gosto-1.3.1.zip`. Keep it outside the project folder.
- The `pnpm modulo` command uses your terminal's language (Portuguese, English or Spanish). To change it, use `--idioma pt`, `--idioma en` or `--idioma es` (for example, `pnpm modulo listar --idioma en`), or set the `CLONADOR_IDIOMA` variable.

## Install automatically (recommended)

1. Open the terminal in the project folder (the folder with the `package.json`).
2. Run this (change the path to where you saved the zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-gosto-1.3.1.zip
```

3. The command checks the zip, copies the files to the right places and ends with a checklist. Every line must start with ✓. When everything works, the last line is: "Next step: restart the server (Ctrl+C and pnpm dev:all). The new tables are created automatically."
4. Restart the server: in the terminal where the app runs, press `Ctrl+C` and run `pnpm dev:all` again. The new database tables are created automatically on startup.

## Install manually (without the command)

The zip has the same folder structure as the project: every file is already in its final location. Just unzip it over the project folder, merging the folders.

1. Mac or Linux, in the project folder:

```bash
unzip -o ~/Downloads/clonador-modulo-gosto-1.3.1.zip -d .
```

   Windows (PowerShell), in the project folder:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-gosto-1.3.1.zip .
```

2. Restart the server (`Ctrl+C` and `pnpm dev:all`).
3. Run the check:

```bash
pnpm modulo verificar gosto
```

No Clonador core file is edited. The module only adds new files and plugs itself in: the server finds the module folder on startup, and the web app finds its `index.tsx` when it loads.

## How to confirm it worked

- In the terminal, `pnpm modulo verificar gosto` ends with "All good.".
- With the server running, `pnpm modulo verificar gosto --servidor http://127.0.0.1:3310` confirms that the server has already loaded the module.
- In the browser, the side menu now shows: **My taste**.

## What changes in the database

The server applies these migrations automatically, in order (each one only once): `0001_gosto.sql`. They only create new tables for the module. Your existing data is not erased.

## Where each file goes

Each file is already at its destination path: the zip and the project folder share the same structure. Below is what each folder is for.

**`apps/server/src/modulos/gosto/`**: Server: the module's entry point and what it does behind the scenes.

- `apps/server/src/modulos/gosto/acoes.ts`
- `apps/server/src/modulos/gosto/acompanhar.integracao.test.ts`
- `apps/server/src/modulos/gosto/acompanhar.ts`
- `apps/server/src/modulos/gosto/analise.test.ts`
- `apps/server/src/modulos/gosto/analise.ts`
- `apps/server/src/modulos/gosto/ceder.ts`
- `apps/server/src/modulos/gosto/contas.test.ts`
- `apps/server/src/modulos/gosto/contas.ts`
- `apps/server/src/modulos/gosto/dados.ts`
- `apps/server/src/modulos/gosto/estimativa.test.ts`
- `apps/server/src/modulos/gosto/estimativa.ts`
- `apps/server/src/modulos/gosto/fixture.ts`
- `apps/server/src/modulos/gosto/importacao.ts`
- `apps/server/src/modulos/gosto/importar.test.ts`
- `apps/server/src/modulos/gosto/importar.ts`
- `apps/server/src/modulos/gosto/index.ts`
- `apps/server/src/modulos/gosto/itens-da-conta.integracao.test.ts`
- `apps/server/src/modulos/gosto/itens-da-conta.test.ts`
- `apps/server/src/modulos/gosto/itens-da-conta.ts`
- `apps/server/src/modulos/gosto/ligacao.test.ts`
- `apps/server/src/modulos/gosto/ligacao.ts`
- `apps/server/src/modulos/gosto/perguntas.test.ts`
- `apps/server/src/modulos/gosto/perguntas.ts`
- `apps/server/src/modulos/gosto/pontos.ts`
- `apps/server/src/modulos/gosto/rotas.integracao.test.ts`
- `apps/server/src/modulos/gosto/schema.ts`
- `apps/server/src/modulos/gosto/sugestao.test.ts`
- `apps/server/src/modulos/gosto/sugestao.ts`
- `apps/server/src/modulos/gosto/tarefas.integracao.test.ts`
- `apps/server/src/modulos/gosto/tipos.ts`
- `apps/server/src/modulos/gosto/zip.test.ts`
- `apps/server/src/modulos/gosto/zip.ts`

**`apps/server/src/modulos/gosto/i18n/`**: Languages: the module's text in Portuguese, English and Spanish.

- `apps/server/src/modulos/gosto/i18n/en.ts`
- `apps/server/src/modulos/gosto/i18n/es.ts`
- `apps/server/src/modulos/gosto/i18n/index.ts`
- `apps/server/src/modulos/gosto/i18n/pt.ts`

**`apps/server/src/modulos/gosto/jobs/`**: Server: background tasks that run from the queue.

- `apps/server/src/modulos/gosto/jobs/classificar-item.ts`
- `apps/server/src/modulos/gosto/jobs/ler-seguidores.ts`

**`apps/server/src/modulos/gosto/migracoes/`**: Database: creates the module's tables. It runs automatically when the server starts.

- `apps/server/src/modulos/gosto/migracoes/0001_gosto.sql`

**`apps/server/src/modulos/gosto/providers/`**: Server: talks to outside services (OpenRouter, Apify and the like).

- `apps/server/src/modulos/gosto/providers/apify-perfis.ts`

**`apps/server/src/modulos/gosto/routes/`**: Server: the API endpoints, that is, what the screens request from the server.

- `apps/server/src/modulos/gosto/routes/gosto.ts`

**`apps/web/src/modulos/gosto/`**: Screen: the module's entry point (routes, menu and slots).

- `apps/web/src/modulos/gosto/index.tsx`

**`apps/web/src/modulos/gosto/components/`**: Screen: components used by the module's pages.

- `apps/web/src/modulos/gosto/components/gosto-acompanhar.tsx`
- `apps/web/src/modulos/gosto/components/gosto-analise.tsx`
- `apps/web/src/modulos/gosto/components/gosto-avatar.tsx`
- `apps/web/src/modulos/gosto/components/gosto-barras.tsx`
- `apps/web/src/modulos/gosto/components/gosto-bloco-pessoa.tsx`
- `apps/web/src/modulos/gosto/components/gosto-chips.tsx`
- `apps/web/src/modulos/gosto/components/gosto-conta-linha.tsx`
- `apps/web/src/modulos/gosto/components/gosto-contas.tsx`
- `apps/web/src/modulos/gosto/components/gosto-conteudos.tsx`
- `apps/web/src/modulos/gosto/components/gosto-copiar.tsx`
- `apps/web/src/modulos/gosto/components/gosto-faixa.tsx`
- `apps/web/src/modulos/gosto/components/gosto-importar.tsx`
- `apps/web/src/modulos/gosto/components/gosto-passo.tsx`

**`apps/web/src/modulos/gosto/i18n/`**: Languages: the module's text in Portuguese, English and Spanish.

- `apps/web/src/modulos/gosto/i18n/en.ts`
- `apps/web/src/modulos/gosto/i18n/es.ts`
- `apps/web/src/modulos/gosto/i18n/pt.ts`

**`apps/web/src/modulos/gosto/lib/`**: Screen: the module's server requests, types and calculations.

- `apps/web/src/modulos/gosto/lib/acompanhar.test.ts`
- `apps/web/src/modulos/gosto/lib/acompanhar.ts`
- `apps/web/src/modulos/gosto/lib/api.ts`
- `apps/web/src/modulos/gosto/lib/arquivo.test.ts`
- `apps/web/src/modulos/gosto/lib/arquivo.ts`
- `apps/web/src/modulos/gosto/lib/barras.test.ts`
- `apps/web/src/modulos/gosto/lib/barras.ts`
- `apps/web/src/modulos/gosto/lib/cache.test.ts`
- `apps/web/src/modulos/gosto/lib/cache.ts`
- `apps/web/src/modulos/gosto/lib/chaves.test.ts`
- `apps/web/src/modulos/gosto/lib/chaves.ts`
- `apps/web/src/modulos/gosto/lib/contas.test.ts`
- `apps/web/src/modulos/gosto/lib/contas.ts`
- `apps/web/src/modulos/gosto/lib/custo.test.ts`
- `apps/web/src/modulos/gosto/lib/custo.ts`
- `apps/web/src/modulos/gosto/lib/dicionario.test.ts`
- `apps/web/src/modulos/gosto/lib/fila.test.ts`
- `apps/web/src/modulos/gosto/lib/fila.ts`
- `apps/web/src/modulos/gosto/lib/formato.test.ts`
- `apps/web/src/modulos/gosto/lib/formato.ts`
- `apps/web/src/modulos/gosto/lib/itens.test.ts`
- `apps/web/src/modulos/gosto/lib/itens.ts`
- `apps/web/src/modulos/gosto/lib/passos.test.ts`
- `apps/web/src/modulos/gosto/lib/passos.ts`
- `apps/web/src/modulos/gosto/lib/queries.ts`
- `apps/web/src/modulos/gosto/lib/resumo.test.ts`
- `apps/web/src/modulos/gosto/lib/resumo.ts`
- `apps/web/src/modulos/gosto/lib/rotulos.test.ts`
- `apps/web/src/modulos/gosto/lib/rotulos.ts`
- `apps/web/src/modulos/gosto/lib/types.ts`

**`apps/web/src/modulos/gosto/pages/`**: Screen: the module's full pages.

- `apps/web/src/modulos/gosto/pages/gosto.tsx`

**`docs/modulos/gosto/`**: This documentation, in Portuguese, English and Spanish.

- `docs/modulos/gosto/INSTALAR.es.md`
- `docs/modulos/gosto/INSTALAR.md`
- `docs/modulos/gosto/INSTALL.md`
- `docs/modulos/gosto/README.md`

**`modulos/`**: The module's ID card: name, version and which modules it needs.

- `modulos/gosto.json`

**`modulos/arquivos/`**: The module's file list, with each file's fingerprint. The check command uses this list.

- `modulos/arquivos/gosto.json`

Total: 95 files.

## If something goes wrong

| What you see | What to do |
|---|---|
| `The module "gosto" needs the module ...` | Install the module the message asks for and run again. |
| `These files already exist and differ from the zip` | Someone edited the module's files. Run again with `--sobrescrever`: the installer keeps a copy of your files in `.clonador-backup`. |
| `pnpm modulo verificar gosto` shows ✗ on "file(s) missing" | Run the installer again with the same zip. It only restores what is missing. |
| The menu does not show the module | Restart the server and reload the page (Cmd+Shift+R). |

## Remove

```bash
pnpm modulo remover gosto
```

The command only deletes files that are unchanged since installation. The module's data stays in the database, so installing again brings everything back.
