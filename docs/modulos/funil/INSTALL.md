# Install the Funil module (version 1.4.0)

> This guide is also available in other languages: [Português](INSTALAR.md) and [Español](INSTALAR.es.md).

Pick a person or a company (their page in the Ad Library) and see, with the cost shown up front, their whole funnel: where each ad leads, what each sales page says, what Google shows, and a summary of who the lead is, the arguments and the path. It also maps the competitors of a keyword, through the Meta ads of whoever keeps the most creatives running the longest, or through the Google search.

## Before you start

- The Clonador base package is already installed and opens in your browser at http://localhost:5310.
- This module needs: **Pesquisa**. To see what is already installed, run `pnpm modulo listar`.
- The **Pesquisa** module must be in version **1.16.0** or newer. If yours is older, install its new zip first.
- This module needs core **1.8.0** or newer (the version in `package.json`).
- Keys it uses: Apify, OpenRouter, Jev (opcional). Paste each one in Settings, inside the app.
- The file you received is called `clonador-modulo-funil-1.4.0.zip`. Keep it outside the project folder.
- The `pnpm modulo` command uses your terminal's language (Portuguese, English or Spanish). To change it, use `--idioma pt`, `--idioma en` or `--idioma es` (for example, `pnpm modulo listar --idioma en`), or set the `CLONADOR_IDIOMA` variable.

## Install automatically (recommended)

1. Open the terminal in the project folder (the folder with the `package.json`).
2. Run this (change the path to where you saved the zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-funil-1.4.0.zip
```

3. The command checks the zip, copies the files to the right places and ends with a checklist. Every line must start with ✓. When everything works, the last line is: "Next step: restart the server (Ctrl+C and pnpm dev:all). The new tables are created automatically."
4. Restart the server: in the terminal where the app runs, press `Ctrl+C` and run `pnpm dev:all` again. The new database tables are created automatically on startup.

## Install manually (without the command)

The zip has the same folder structure as the project: every file is already in its final location. Just unzip it over the project folder, merging the folders.

1. Mac or Linux, in the project folder:

```bash
unzip -o ~/Downloads/clonador-modulo-funil-1.4.0.zip -d .
```

   Windows (PowerShell), in the project folder:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-funil-1.4.0.zip .
```

2. Restart the server (`Ctrl+C` and `pnpm dev:all`).
3. Run the check:

```bash
pnpm modulo verificar funil
```

No Clonador core file is edited. The module only adds new files and plugs itself in: the server finds the module folder on startup, and the web app finds its `index.tsx` when it loads.

## How to confirm it worked

- In the terminal, `pnpm modulo verificar funil` ends with "All good.".
- With the server running, `pnpm modulo verificar funil --servidor http://127.0.0.1:3310` confirms that the server has already loaded the module.
- In the browser, the side menu now shows: **Funnel**, **New funnel**.

## What changes in the database

The server applies these migrations automatically, in order (each one only once): `0001_funil.sql`, `0002_funil_anuncios.sql`. They only create new tables for the module. Your existing data is not erased.

## Where each file goes

Each file is already at its destination path: the zip and the project folder share the same structure. Below is what each folder is for.

**`apps/server/src/modulos/funil/`**: Server: the module's entry point and what it does behind the scenes.

- `apps/server/src/modulos/funil/acoes.ts`
- `apps/server/src/modulos/funil/destino.test.ts`
- `apps/server/src/modulos/funil/destino.ts`
- `apps/server/src/modulos/funil/escolha.test.ts`
- `apps/server/src/modulos/funil/escolha.ts`
- `apps/server/src/modulos/funil/estimativa.test.ts`
- `apps/server/src/modulos/funil/estimativa.ts`
- `apps/server/src/modulos/funil/estudo.ts`
- `apps/server/src/modulos/funil/fila.ts`
- `apps/server/src/modulos/funil/index.ts`
- `apps/server/src/modulos/funil/mapa.test.ts`
- `apps/server/src/modulos/funil/mapa.ts`
- `apps/server/src/modulos/funil/maquina-anuncios.integracao.test.ts`
- `apps/server/src/modulos/funil/maquina-pessoa.integracao.test.ts`
- `apps/server/src/modulos/funil/maquina.integracao.test.ts`
- `apps/server/src/modulos/funil/modelo-funil.test.ts`
- `apps/server/src/modulos/funil/modelo-funil.ts`
- `apps/server/src/modulos/funil/ranking.test.ts`
- `apps/server/src/modulos/funil/ranking.ts`
- `apps/server/src/modulos/funil/rotas.integracao.test.ts`
- `apps/server/src/modulos/funil/schema.ts`
- `apps/server/src/modulos/funil/sem-anuncios.ts`
- `apps/server/src/modulos/funil/termo.ts`
- `apps/server/src/modulos/funil/transparencia.test.ts`
- `apps/server/src/modulos/funil/transparencia.ts`

**`apps/server/src/modulos/funil/i18n/`**: Languages: the module's text in Portuguese, English and Spanish.

- `apps/server/src/modulos/funil/i18n/en.ts`
- `apps/server/src/modulos/funil/i18n/es.ts`
- `apps/server/src/modulos/funil/i18n/index.ts`
- `apps/server/src/modulos/funil/i18n/pt.ts`

**`apps/server/src/modulos/funil/jobs/`**: Server: background tasks that run from the queue.

- `apps/server/src/modulos/funil/jobs/avancar.ts`
- `apps/server/src/modulos/funil/jobs/transparencia.ts`

**`apps/server/src/modulos/funil/migracoes/`**: Database: creates the module's tables. It runs automatically when the server starts.

- `apps/server/src/modulos/funil/migracoes/0001_funil.sql`
- `apps/server/src/modulos/funil/migracoes/0002_funil_anuncios.sql`

**`apps/server/src/modulos/funil/providers/`**: Server: talks to outside services (OpenRouter, Apify and the like).

- `apps/server/src/modulos/funil/providers/apify-transparencia.ts`

**`apps/server/src/modulos/funil/routes/`**: Server: the API endpoints, that is, what the screens request from the server.

- `apps/server/src/modulos/funil/routes/funis.ts`

**`apps/web/src/modulos/funil/`**: Screen: the module's entry point (routes, menu and slots).

- `apps/web/src/modulos/funil/index.tsx`

**`apps/web/src/modulos/funil/components/`**: Screen: components used by the module's pages.

- `apps/web/src/modulos/funil/components/funil-amostra.tsx`
- `apps/web/src/modulos/funil/components/funil-andamento.tsx`
- `apps/web/src/modulos/funil/components/funil-anunciante.tsx`
- `apps/web/src/modulos/funil/components/funil-card.tsx`
- `apps/web/src/modulos/funil/components/funil-concorrente.tsx`
- `apps/web/src/modulos/funil/components/funil-copiar.tsx`
- `apps/web/src/modulos/funil/components/funil-degraus.tsx`
- `apps/web/src/modulos/funil/components/funil-desenho.tsx`
- `apps/web/src/modulos/funil/components/funil-escolha.tsx`
- `apps/web/src/modulos/funil/components/funil-estudar.tsx`
- `apps/web/src/modulos/funil/components/funil-gasto.tsx`
- `apps/web/src/modulos/funil/components/funil-google.tsx`
- `apps/web/src/modulos/funil/components/funil-oferta-card.tsx`
- `apps/web/src/modulos/funil/components/funil-oferta-ficha.tsx`
- `apps/web/src/modulos/funil/components/funil-resumo.tsx`
- `apps/web/src/modulos/funil/components/funil-selo.tsx`
- `apps/web/src/modulos/funil/components/funil-sintese.tsx`
- `apps/web/src/modulos/funil/components/novo-funil-custo.tsx`
- `apps/web/src/modulos/funil/components/novo-funil-form.tsx`
- `apps/web/src/modulos/funil/components/novo-funil-pessoa.tsx`

**`apps/web/src/modulos/funil/i18n/`**: Languages: the module's text in Portuguese, English and Spanish.

- `apps/web/src/modulos/funil/i18n/en.ts`
- `apps/web/src/modulos/funil/i18n/es.ts`
- `apps/web/src/modulos/funil/i18n/pt.ts`

**`apps/web/src/modulos/funil/lib/`**: Screen: the module's server requests, types and calculations.

- `apps/web/src/modulos/funil/lib/amostra.test.ts`
- `apps/web/src/modulos/funil/lib/andamento.test.ts`
- `apps/web/src/modulos/funil/lib/andamento.ts`
- `apps/web/src/modulos/funil/lib/anunciante.test.ts`
- `apps/web/src/modulos/funil/lib/anunciante.ts`
- `apps/web/src/modulos/funil/lib/api.ts`
- `apps/web/src/modulos/funil/lib/atraso.ts`
- `apps/web/src/modulos/funil/lib/biblioteca-url.test.ts`
- `apps/web/src/modulos/funil/lib/caminho.test.ts`
- `apps/web/src/modulos/funil/lib/caminho.ts`
- `apps/web/src/modulos/funil/lib/degraus.test.ts`
- `apps/web/src/modulos/funil/lib/degraus.ts`
- `apps/web/src/modulos/funil/lib/escolha.test.ts`
- `apps/web/src/modulos/funil/lib/escolha.ts`
- `apps/web/src/modulos/funil/lib/estimativa.test.ts`
- `apps/web/src/modulos/funil/lib/estimativa.ts`
- `apps/web/src/modulos/funil/lib/mapa-texto.test.ts`
- `apps/web/src/modulos/funil/lib/mapa-texto.ts`
- `apps/web/src/modulos/funil/lib/novo.test.ts`
- `apps/web/src/modulos/funil/lib/novo.ts`
- `apps/web/src/modulos/funil/lib/oferta.test.ts`
- `apps/web/src/modulos/funil/lib/oferta.ts`
- `apps/web/src/modulos/funil/lib/pessoa.test.ts`
- `apps/web/src/modulos/funil/lib/pessoa.ts`
- `apps/web/src/modulos/funil/lib/queries.ts`
- `apps/web/src/modulos/funil/lib/sintese.test.ts`
- `apps/web/src/modulos/funil/lib/sintese.ts`
- `apps/web/src/modulos/funil/lib/textos-sem-valor.test.ts`
- `apps/web/src/modulos/funil/lib/types.ts`

**`apps/web/src/modulos/funil/pages/`**: Screen: the module's full pages.

- `apps/web/src/modulos/funil/pages/funil.tsx`
- `apps/web/src/modulos/funil/pages/funis.tsx`
- `apps/web/src/modulos/funil/pages/novo.tsx`

**`docs/modulos/funil/`**: This documentation, in Portuguese, English and Spanish.

- `docs/modulos/funil/INSTALAR.es.md`
- `docs/modulos/funil/INSTALAR.md`
- `docs/modulos/funil/INSTALL.md`
- `docs/modulos/funil/README.md`

**`modulos/`**: The module's ID card: name, version and which modules it needs.

- `modulos/funil.json`

**`modulos/arquivos/`**: The module's file list, with each file's fingerprint. The check command uses this list.

- `modulos/arquivos/funil.json`

Total: 97 files.

## If something goes wrong

| What you see | What to do |
|---|---|
| `The module "funil" needs the module ...` | Install the module the message asks for and run again. |
| `These files already exist and differ from the zip` | Someone edited the module's files. Run again with `--sobrescrever`: the installer keeps a copy of your files in `.clonador-backup`. |
| `pnpm modulo verificar funil` shows ✗ on "file(s) missing" | Run the installer again with the same zip. It only restores what is missing. |
| The menu does not show the module | Restart the server and reload the page (Cmd+Shift+R). |

## Remove

```bash
pnpm modulo remover funil
```

The command only deletes files that are unchanged since installation. The module's data stays in the database, so installing again brings everything back.
