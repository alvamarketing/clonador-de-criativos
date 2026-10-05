# Módulo Funil

Esqueleto criado por `pnpm modulo novo funil`. Fica onde o autor do módulo explica o que ele faz.

## Regras que o módulo segue

- Só os arquivos das pastas `apps/server/src/modulos/funil/`, `apps/web/src/modulos/funil/` e `docs/modulos/funil/`, mais `modulos/funil.json`, pertencem ao módulo.
- O módulo nunca edita arquivos do núcleo. Para aparecer no menu, ele exporta `modulo` em `apps/web/src/modulos/funil/index.tsx`. Para ter rotas e tarefas no servidor, ele exporta `modulo` em `apps/server/src/modulos/funil/index.ts`.
- O módulo só importa outro módulo que estiver em `depende` no manifesto. O teste `pnpm --filter server test src/fronteiras.test.ts` confere isso.
- Todo texto que a pessoa lê passa por `t("funil.chave")` e mora nos dicionários `i18n/{pt,en,es}.ts` (tela e servidor). Veja `docs/modulos/IDIOMAS.md`.
- As tabelas novas nascem em `migracoes/NNNN_nome.sql`, numeradas em sequência. Nunca edite uma migração que já foi aplicada: crie a próxima.

## Passos para entregar

1. `pnpm typecheck && pnpm lint && pnpm test`
2. Suba a versão em `modulos/funil.json`.
3. `pnpm modulo empacotar funil` gera o zip em `pacotes/`, com o guia de instalação em três idiomas (`INSTALAR.md`, `INSTALL.md` e `INSTALAR.es.md`). Para o guia sair em inglês e espanhol, traduza `descricao` e `telas` em `traducoes`, no manifesto `modulos/funil.json`.
4. `pnpm pacotes:testar` instala os zips do zero numa pasta vazia e confere tudo.
