# Instalar o Clonador (versão 1.9.0)

> Este guia também existe em outros idiomas: [English](INSTALL.md) e [Español](INSTALAR.es.md).

Este pacote traz o app completo com **Pesquisa** 1.16.0. Outros módulos chegam em zips separados e se instalam por cima, sem mexer no que já existe.

## O que você precisa ter

| Item | Versão | Como conferir |
|---|---|---|
| Node.js | 22 ou mais novo | `node -v` |
| pnpm | 11 | `pnpm -v` (se faltar: `corepack enable`) |
| Docker | qualquer versão atual | `docker -v` |

O Docker serve só para rodar o banco de dados (Postgres 17) numa caixa isolada. Se você já tem um Postgres 17, pode usá-lo: pule o passo 4 e aponte `DATABASE_URL` no `.env` para ele.

## Instalar, passo a passo

Cada passo tem o comando exato e o resultado esperado.

1. Descompacte o zip numa pasta só dele. Evite pastas dentro do iCloud, Dropbox ou OneDrive.

```bash
unzip clonador-base-1.9.0.zip -d clonador && cd clonador
```

2. Crie o arquivo de configuração. Não precisa preencher nada nele: as chaves dos serviços entram depois, dentro do app.

```bash
cp .env.example .env
```

3. Instale as peças que o app usa. Resultado esperado: termina sem erro em 1 a 3 minutos.

```bash
pnpm install
```

4. Ligue o banco de dados. Resultado esperado: `docker ps` mostra `clonador-postgres` com a porta `127.0.0.1:5433`.

```bash
pnpm db:subir
```

5. Ligue o app. As tabelas do banco nascem sozinhas nesta partida. Resultado esperado: o terminal mostra `[módulos] instalados: ...` e `Clonador: API em http://127.0.0.1:3310/api`.

```bash
pnpm dev:all
```

6. Abra http://localhost:5310 no navegador. A tela inicial é **Novo pedido**.

7. Cole as suas chaves em **Configurações** (os módulos deste pacote usam: OpenRouter, Apify, Jev (opcional)).

8. Confira a instalação:

```bash
pnpm modulo verificar
```

Todas as linhas devem começar com ✓, e o comando termina com "Tudo certo.".

## Instalar outro módulo depois

Cada módulo vem num zip com o próprio guia de instalação, em português, inglês e espanhol (`INSTALAR.md`, `INSTALL.md` e `INSTALAR.es.md`, na pasta `docs/modulos/<id>/`). O caminho curto é:

```bash
pnpm modulo instalar caminho/do/zip-do-modulo.zip
```

Depois reinicie o servidor (`Ctrl+C` e `pnpm dev:all`). Quando tudo dá certo, a última linha do comando é: "Próximo passo: reinicie o servidor (Ctrl+C e pnpm dev:all). As tabelas novas nascem sozinhas."

## Comandos úteis

| Comando | Para que serve |
|---|---|
| `pnpm modulo listar` | Mostra os módulos instalados e se estão íntegros. |
| `pnpm modulo verificar [id]` | Confere arquivos, dependências e banco de um módulo (ou de todos). |
| `pnpm modulo instalar <zip>` | Instala ou atualiza um módulo a partir do zip. |
| `pnpm modulo remover <id>` | Remove um módulo. Os dados dele continuam no banco. |
| `pnpm typecheck`, `pnpm lint`, `pnpm test` | Checagens de qualidade do código. |

## Idioma do comando

O comando `pnpm modulo` fala o idioma do seu terminal (português, inglês ou espanhol). Para trocar, use `--idioma pt`, `--idioma en` ou `--idioma es` (por exemplo, `pnpm modulo listar --idioma en`), ou defina a variável `CLONADOR_IDIOMA`.

## Quem usa Claude Code ou Codex

Abra a pasta do projeto no agente e peça: "Siga o INSTALAR.md deste projeto, passo a passo, e me diga o resultado de cada passo." Todos os passos acima são comandos exatos, então o agente não precisa adivinhar nada.

## Se algo der errado

| O que aparece | O que fazer |
|---|---|
| `A porta 3310 já está em uso` | Outro programa usa a porta. Troque `PORT` no `.env` (e `API_URL` ao rodar a tela). |
| `ECONNREFUSED 127.0.0.1:5433` | O banco não está de pé. Rode `pnpm db:subir` e espere 5 segundos. |
| `Cannot find module` | Falta instalar as peças. Rode `pnpm install`. |
| Tela abre mas nada carrega | O servidor não ligou. Olhe o terminal do `pnpm dev:all`: a primeira linha de erro diz o motivo. |
