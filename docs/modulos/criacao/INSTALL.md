# Install the Criação module (version 1.3.1)

> This guide is also available in other languages: [Português](INSTALAR.md) and [Español](INSTALAR.es.md).

Create your own pieces from what Research found: brands and materials, new texts, images and the list of creatives.

## Before you start

- The Clonador base package is already installed and opens in your browser at http://localhost:5310.
- This module needs: **Pesquisa**. To see what is already installed, run `pnpm modulo listar`.
- The **Pesquisa** module must be in version **1.9.0** or newer. If yours is older, install its new zip first.
- This module needs core **1.7.0** or newer (the version in `package.json`).
- Keys it uses: OpenRouter. Paste each one in Settings, inside the app.
- The file you received is called `clonador-modulo-criacao-1.3.1.zip`. Keep it outside the project folder.
- The `pnpm modulo` command uses your terminal's language (Portuguese, English or Spanish). To change it, use `--idioma pt`, `--idioma en` or `--idioma es` (for example, `pnpm modulo listar --idioma en`), or set the `CLONADOR_IDIOMA` variable.

## Install automatically (recommended)

1. Open the terminal in the project folder (the folder with the `package.json`).
2. Run this (change the path to where you saved the zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-criacao-1.3.1.zip
```

3. The command checks the zip, copies the files to the right places and ends with a checklist. Every line must start with ✓. When everything works, the last line is: "Next step: restart the server (Ctrl+C and pnpm dev:all). The new tables are created automatically."
4. Restart the server: in the terminal where the app runs, press `Ctrl+C` and run `pnpm dev:all` again. The new database tables are created automatically on startup.

## Install manually (without the command)

The zip has the same folder structure as the project: every file is already in its final location. Just unzip it over the project folder, merging the folders.

1. Mac or Linux, in the project folder:

```bash
unzip -o ~/Downloads/clonador-modulo-criacao-1.3.1.zip -d .
```

   Windows (PowerShell), in the project folder:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-criacao-1.3.1.zip .
```

2. Restart the server (`Ctrl+C` and `pnpm dev:all`).
3. Run the check:

```bash
pnpm modulo verificar criacao
```

No Clonador core file is edited. The module only adds new files and plugs itself in: the server finds the module folder on startup, and the web app finds its `index.tsx` when it loads.

## How to confirm it worked

- In the terminal, `pnpm modulo verificar criacao` ends with "All good.".
- With the server running, `pnpm modulo verificar criacao --servidor http://127.0.0.1:3310` confirms that the server has already loaded the module.
- In the browser, the side menu now shows: **Creatives**, **Brands and materials**.
- It fills these slots in the app: `pesquisa:clonar`, `pesquisa:novo-pedido-marca`. Where a "module not installed" notice used to appear, the feature now shows up.

## What changes in the database

The server applies these migrations automatically, in order (each one only once): `0001_criacao.sql`. They only create new tables for the module. Your existing data is not erased.

## Where each file goes

Each file is already at its destination path: the zip and the project folder share the same structure. Below is what each folder is for.

**`apps/server/src/modulos/criacao/`**: Server: the module's entry point and what it does behind the scenes.

- `apps/server/src/modulos/criacao/index.ts`
- `apps/server/src/modulos/criacao/integracao.test.ts`
- `apps/server/src/modulos/criacao/schema.ts`
- `apps/server/src/modulos/criacao/zip.ts`

**`apps/server/src/modulos/criacao/geracao/`**: Server: the module's internal helpers.

- `apps/server/src/modulos/criacao/geracao/geracao.test.ts`
- `apps/server/src/modulos/criacao/geracao/gerador-izi.test.ts`
- `apps/server/src/modulos/criacao/geracao/gerador-izi.ts`
- `apps/server/src/modulos/criacao/geracao/gerador-openrouter.ts`
- `apps/server/src/modulos/criacao/geracao/geradores.ts`
- `apps/server/src/modulos/criacao/geracao/idioma.test.ts`
- `apps/server/src/modulos/criacao/geracao/niveis.ts`
- `apps/server/src/modulos/criacao/geracao/plano.ts`
- `apps/server/src/modulos/criacao/geracao/prompt.ts`
- `apps/server/src/modulos/criacao/geracao/referencia.ts`

**`apps/server/src/modulos/criacao/i18n/`**: Languages: the module's text in Portuguese, English and Spanish.

- `apps/server/src/modulos/criacao/i18n/en.ts`
- `apps/server/src/modulos/criacao/i18n/es.ts`
- `apps/server/src/modulos/criacao/i18n/index.ts`
- `apps/server/src/modulos/criacao/i18n/pt.ts`

**`apps/server/src/modulos/criacao/jobs/`**: Server: background tasks that run from the queue.

- `apps/server/src/modulos/criacao/jobs/gerar-imagem.ts`

**`apps/server/src/modulos/criacao/migracoes/`**: Database: creates the module's tables. It runs automatically when the server starts.

- `apps/server/src/modulos/criacao/migracoes/0001_criacao.sql`

**`apps/server/src/modulos/criacao/routes/`**: Server: the API endpoints, that is, what the screens request from the server.

- `apps/server/src/modulos/criacao/routes/clones.ts`
- `apps/server/src/modulos/criacao/routes/marcas.ts`

**`apps/web/src/modulos/criacao/`**: Screen: the module's entry point (routes, menu and slots).

- `apps/web/src/modulos/criacao/index.tsx`

**`apps/web/src/modulos/criacao/components/`**: Screen: components used by the module's pages.

- `apps/web/src/modulos/criacao/components/botao-clonar.tsx`
- `apps/web/src/modulos/criacao/components/campo-cor.tsx`
- `apps/web/src/modulos/criacao/components/criativo-card.tsx`
- `apps/web/src/modulos/criacao/components/marca-card.tsx`
- `apps/web/src/modulos/criacao/components/marca-form.tsx`
- `apps/web/src/modulos/criacao/components/marca-painel.tsx`
- `apps/web/src/modulos/criacao/components/marca-vitrine.tsx`
- `apps/web/src/modulos/criacao/components/materiais-marca.tsx`
- `apps/web/src/modulos/criacao/components/novo-criativo-dialog.tsx`
- `apps/web/src/modulos/criacao/components/novo-criativo-fonte.tsx`
- `apps/web/src/modulos/criacao/components/novo-criativo-pecas.tsx`
- `apps/web/src/modulos/criacao/components/seletor-de-marca.tsx`

**`apps/web/src/modulos/criacao/i18n/`**: Languages: the module's text in Portuguese, English and Spanish.

- `apps/web/src/modulos/criacao/i18n/en.ts`
- `apps/web/src/modulos/criacao/i18n/es.ts`
- `apps/web/src/modulos/criacao/i18n/pt.ts`

**`apps/web/src/modulos/criacao/lib/`**: Screen: the module's server requests, types and calculations.

- `apps/web/src/modulos/criacao/lib/api.ts`
- `apps/web/src/modulos/criacao/lib/queries.ts`
- `apps/web/src/modulos/criacao/lib/types.ts`

**`apps/web/src/modulos/criacao/pages/`**: Screen: the module's full pages.

- `apps/web/src/modulos/criacao/pages/criativos.tsx`
- `apps/web/src/modulos/criacao/pages/marcas.tsx`

**`apps/web/src/modulos/criacao/pages/clonar/`**: Screen: the module's full pages.

- `apps/web/src/modulos/criacao/pages/clonar/index.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-custo.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-marca.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-referencia.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-resultado.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-textos.tsx`

**`docs/modulos/criacao/`**: This documentation, in Portuguese, English and Spanish.

- `docs/modulos/criacao/INSTALAR.es.md`
- `docs/modulos/criacao/INSTALAR.md`
- `docs/modulos/criacao/INSTALL.md`

**`modulos/`**: The module's ID card: name, version and which modules it needs.

- `modulos/criacao.json`

**`modulos/arquivos/`**: The module's file list, with each file's fingerprint. The check command uses this list.

- `modulos/arquivos/criacao.json`

Total: 54 files.

## If something goes wrong

| What you see | What to do |
|---|---|
| `The module "criacao" needs the module ...` | Install the module the message asks for and run again. |
| `These files already exist and differ from the zip` | Someone edited the module's files. Run again with `--sobrescrever`: the installer keeps a copy of your files in `.clonador-backup`. |
| `pnpm modulo verificar criacao` shows ✗ on "file(s) missing" | Run the installer again with the same zip. It only restores what is missing. |
| The menu does not show the module | Restart the server and reload the page (Cmd+Shift+R). |

## Remove

```bash
pnpm modulo remover criacao
```

The command only deletes files that are unchanged since installation. The module's data stays in the database, so installing again brings everything back.
