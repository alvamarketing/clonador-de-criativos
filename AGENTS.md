# Clonador de Criativos

App local que pesquisa anúncios (Meta Ad Library), páginas de venda (Google) e perfis de redes sociais, lê tudo com IA, mostra os padrões e ajuda a criar peças novas inspiradas na ideia, nunca copiadas. Cada pessoa traz as próprias chaves (OpenRouter, Apify, Jev, izi). Versão 1.9.0. Repositório: alvamarketing/clonador-de-criativos.

## Mapa

- `apps/web`: tela (React, Vite, Tailwind, shadcn/ui).
- `apps/server`: API, fila de tarefas e provedores (Hono, Postgres, Drizzle).
- `apps/server/src`: o núcleo (fila, cofre de chaves, custos, migrador, carregador de módulos).
- `apps/server/src/modulos/<id>` e `apps/web/src/modulos/<id>`: o código de cada módulo.
- `modulos/`: manifesto de cada módulo (`<id>.json`). Em `modulos/arquivos/`, a lista de arquivos de cada um.
- `pacotes/`: zips gerados (base e módulos). Fora do Git.
- `docs/`: `DECISOES.md` (decisões, o que foi medido e o que deu errado), `modulos/<id>/` (guia de cada módulo), `superpowers/specs/` (desenho de cada funcionalidade), `wireframes/`.
- `storage/`: vídeos, imagens, prints e `.chave-mestra`. Fora do Git.

Módulos: Pesquisa (base), Criação (precisa de Pesquisa), Funil (precisa de Pesquisa), Gosto.

## Comandos

Requisitos: Node 22 ou mais, pnpm 11, Docker. Banco: Postgres 17 na porta 5433.

- Instalar: `cp .env.example .env` e `pnpm install`
- Banco: `pnpm db:subir`
- Rodar tela e servidor: `pnpm dev:all` (tela em http://localhost:5310, API em http://127.0.0.1:3310/api)
- Só a tela: `pnpm dev`. Só o servidor: `pnpm dev:server`
- Testar: `pnpm test` (cerca de 1 minuto, sem rede paga e sem chave: Apify, OpenRouter e Jev são de mentira)
- Construir: `pnpm build` (só a tela)
- Conferir: `pnpm typecheck` e `pnpm lint`
- Módulos: `pnpm modulo listar | verificar [id] | instalar <zip> | remover <id> | novo <id> "<Nome>"`
- Gerar zips: `pnpm pacotes base`, `pnpm pacotes <id>`, `pnpm pacotes:testar`

Testes de integração (com banco de verdade) ficam pulados por padrão. Para rodá-los, use um banco só deles:

```
docker exec clonador-postgres psql -U clonador -d postgres -c "create database clonador_teste_int"
TESTE_BANCO=1 DATABASE_URL=postgres://clonador:clonador@localhost:5433/clonador_teste_int pnpm --filter server test
```

## Armadilhas

- Dinheiro: toda coleta e geração custa. Mostre o custo antes de gastar e respeite o limite diário (`ORCAMENTO_USD_DIA`, padrão US$ 1).
- O Apify fecha a conta minutos depois da coleta. O servidor espera 4 segundos e lê de novo.
- Links do Instagram expiram em horas. Capa e vídeo são baixados logo após a coleta e ficam em `storage/`.
- O app nunca compra, nunca preenche formulário e nunca abre página de pagamento ou checkout. Checkout e WhatsApp só são registrados, nunca abertos.
- O clone é inspirado na ideia, nunca cópia. O gerador de imagem não recebe a imagem original.
- A posição no Google é indício, nunca prova de venda.
- Migrações SQL ficam em `apps/server/src/modulos/<id>/migracoes/NNNN_nome.sql`. Para mudar o banco, crie o próximo arquivo. Nunca edite uma migração já aplicada. O Drizzle não gera migrações.
- Fronteiras: o núcleo nunca importa um módulo, e um módulo só importa outro que declarou em `depende`. O teste `src/fronteiras.test.ts` falha se isso for quebrado. Instalar módulo nunca edita arquivo do núcleo.
- "Projeto" na tela e na API é uma linha da tabela `espacos`. A linha `...0001` guarda a configuração do app e não pode ser apagada. Projeto se arquiva, não se apaga. O projeto viaja por `projetoAtual()` (`projeto-atual.ts`), que dá erro fora de contexto.
- Chaves ficam cifradas no banco e nunca voltam para a tela. Faça backup de `storage/.chave-mestra` junto com o banco. Nunca ponha segredo no repositório nem em resposta.
- Sem login: o servidor aceita só a própria máquina (`HOST=127.0.0.1`). Não exponha na internet.
- O `.gitignore` ignora `storage/`, `pacotes/`, `.env`.
- `pnpm-workspace.yaml` lista `packages/*`, mas a pasta real é `pacotes/` (só zips). Não é pacote de código.
- Portas fixas: 5310, 3310 e 5433. Se uma estiver ocupada, o programa para e avisa.
- Traduções em inglês e espanhol (pt, en, es) são revisadas por máquina. Texto novo de tela vai nos três idiomas (ver `docs/modulos/IDIOMAS.md`).
- Vídeo acima de 14 MB não é lido pela IA. Vídeo ainda não é clonado.
- Ao rodar `pnpm test`, o aviso de "dynamic-import-vars" em `modulos.ts` é conhecido e não é falha.

## Onde ler mais

- Instalação passo a passo: `INSTALAR.md` (português), `INSTALL.md` (English) e `INSTALAR.es.md` (español).
- Visão do produto, custos e chaves: `README.md`.
- Decisões e histórico do que foi medido: `docs/DECISOES.md`.
- Guia de cada módulo: `docs/modulos/<id>/`. Desenho de cada funcionalidade: `docs/superpowers/specs/`.
- Skills do projeto: `.claude/skills/`.
