# Install Clonador (version 1.9.0)

> This guide is also available in other languages: [Português](INSTALAR.md) and [Español](INSTALAR.es.md).

This package contains the full app with **Pesquisa** 1.15.0. Other modules come as separate zips and install on top, without touching what is already there.

## What you need

| Item | Version | How to check |
|---|---|---|
| Node.js | 22 or newer | `node -v` |
| pnpm | 11 | `pnpm -v` (if missing: `corepack enable`) |
| Docker | any current version | `docker -v` |

Docker is only used to run the database (Postgres 17) in an isolated container. If you already have Postgres 17, you can use it: skip step 4 and point `DATABASE_URL` in the `.env` to it.

## Install, step by step

Each step has the exact command and the expected result.

1. Unzip the file into a folder of its own. Avoid folders inside iCloud, Dropbox or OneDrive.

```bash
unzip clonador-base-1.9.0.zip -d clonador && cd clonador
```

2. Create the configuration file. You do not need to fill in anything: the service keys are added later, inside the app.

```bash
cp .env.example .env
```

3. Install the packages the app uses. Expected result: it finishes without errors in 1 to 3 minutes.

```bash
pnpm install
```

4. Start the database. Expected result: `docker ps` shows `clonador-postgres` with port `127.0.0.1:5433`.

```bash
pnpm db:subir
```

5. Start the app. The database tables are created automatically on this first start. Expected result: the terminal shows `[módulos] instalados: ...` and `Clonador: API em http://127.0.0.1:3310/api` (the server prints these lines in Portuguese).

```bash
pnpm dev:all
```

6. Open http://localhost:5310 in the browser. The home screen is **New request**.

7. Paste your keys in **Settings** (the modules of this package use: OpenRouter, Apify, Jev (opcional)).

8. Check the installation:

```bash
pnpm modulo verificar
```

Every line must start with ✓, and the command ends with "All good.".

## Install another module later

Each module comes in a zip with its own install guide, in Portuguese, English and Spanish (`INSTALAR.md`, `INSTALL.md` and `INSTALAR.es.md`, in the `docs/modulos/<id>/` folder). The quick way is:

```bash
pnpm modulo instalar caminho/do/zip-do-modulo.zip
```

Then restart the server (`Ctrl+C` and `pnpm dev:all`). When everything works, the last line of the command is: "Next step: restart the server (Ctrl+C and pnpm dev:all). The new tables are created automatically."

## Useful commands

| Command | What it does |
|---|---|
| `pnpm modulo listar` | Shows the installed modules and whether they are intact. |
| `pnpm modulo verificar [id]` | Checks a module's files, dependencies and database (or all modules at once). |
| `pnpm modulo instalar <zip>` | Installs or updates a module from the zip. |
| `pnpm modulo remover <id>` | Removes a module. Its data stays in the database. |
| `pnpm typecheck`, `pnpm lint`, `pnpm test` | Code quality checks. |

## Command language

The `pnpm modulo` command uses your terminal's language (Portuguese, English or Spanish). To change it, use `--idioma pt`, `--idioma en` or `--idioma es` (for example, `pnpm modulo listar --idioma en`), or set the `CLONADOR_IDIOMA` variable.

## If you use Claude Code or Codex

Open the project folder in the agent and ask: "Follow the INSTALL.md of this project, step by step, and tell me the result of each step." All the steps above are exact commands, so the agent does not need to guess anything.

## If something goes wrong

| What you see | What to do |
|---|---|
| `A porta 3310 já está em uso` (the server prints it in Portuguese) | Another program is using the port. Change `PORT` in the `.env` (and `API_URL` when you run the web app). |
| `ECONNREFUSED 127.0.0.1:5433` | The database is not running. Run `pnpm db:subir` and wait 5 seconds. |
| `Cannot find module` | The packages are not installed. Run `pnpm install`. |
| The page opens but nothing loads | The server did not start. Check the `pnpm dev:all` terminal: the first error line shows why. |
