# Instalar o módulo Meu gosto (versão 1.3.1)

> Este guia também existe em outros idiomas: [English](INSTALL.md) e [Español](INSTALAR.es.md).

Suba o arquivo de atividades que o próprio Instagram gera (o zip em JSON) e veja o retrato do que você consome: formatos, temas, aberturas, hashtags e as contas que mais pesam, separando quem você conhece de quem você quer estudar. Mande as contas de interesse para Redes sociais e Pessoas e negócios com um clique, sem coletar nada. Ler seguidores e classificar o conteúdo são opcionais, mostram o custo antes e só rodam no clique.

## Antes de começar

- O Clonador base já está instalado e abre no navegador em http://localhost:5310.
- Este módulo precisa de: **Pesquisa**. Para ver o que já está instalado, rode `pnpm modulo listar`.
- O módulo **Pesquisa** precisa estar na versão **1.15.1** ou mais nova. Se o seu estiver mais antigo, instale primeiro o zip novo dele.
- Este módulo precisa do núcleo **1.9.0** ou mais novo (a versão que está em `package.json`).
- Chaves que ele usa: Apify (opcional), Jev (opcional). Você cola cada uma em Configurações, dentro do app.
- O arquivo que você recebeu se chama `clonador-modulo-gosto-1.3.1.zip`. Guarde-o fora da pasta do projeto.
- O comando `pnpm modulo` fala o idioma do seu terminal (português, inglês ou espanhol). Para trocar, use `--idioma pt`, `--idioma en` ou `--idioma es` (por exemplo, `pnpm modulo listar --idioma en`), ou defina a variável `CLONADOR_IDIOMA`.

## Instalar, caminho automático (recomendado)

1. Abra o terminal na pasta do projeto (a pasta que tem o `package.json`).
2. Rode (troque o caminho pelo lugar onde você guardou o zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-gosto-1.3.1.zip
```

3. O comando confere o zip, copia os arquivos para os lugares certos e termina com a lista de verificação. Todas as linhas devem começar com ✓. Quando tudo dá certo, a última linha é: "Próximo passo: reinicie o servidor (Ctrl+C e pnpm dev:all). As tabelas novas nascem sozinhas."
4. Reinicie o servidor: no terminal onde o app roda, aperte `Ctrl+C` e rode `pnpm dev:all` de novo. As tabelas novas do banco nascem sozinhas nessa partida.

## Instalar, caminho manual (sem o comando)

O zip tem a mesma estrutura de pastas do projeto: cada arquivo já está no caminho final. Basta descompactar por cima da pasta do projeto, mesclando as pastas.

1. Mac ou Linux, na pasta do projeto:

```bash
unzip -o ~/Downloads/clonador-modulo-gosto-1.3.1.zip -d .
```

   Windows (PowerShell), na pasta do projeto:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-gosto-1.3.1.zip .
```

2. Reinicie o servidor (`Ctrl+C` e `pnpm dev:all`).
3. Rode a verificação:

```bash
pnpm modulo verificar gosto
```

Nenhum arquivo do núcleo do Clonador é editado. O módulo só acrescenta arquivos novos e se encaixa sozinho: o servidor descobre a pasta do módulo ao ligar, e a tela descobre o `index.tsx` dele ao carregar.

## Como confirmar que funcionou

- No terminal, `pnpm modulo verificar gosto` termina com "Tudo certo.".
- Com o servidor ligado, `pnpm modulo verificar gosto --servidor http://127.0.0.1:3310` confirma que o servidor já carregou o módulo.
- No navegador, o menu lateral passa a mostrar: **Meu gosto**.

## O que muda no banco de dados

O servidor aplica sozinho, na ordem, estas migrações (cada uma só uma vez): `0001_gosto.sql`. Elas só criam tabelas novas do módulo. Os dados que você já tem não são apagados.

## Onde cada arquivo vai

Cada arquivo vem no caminho do destino: o zip e a pasta do projeto têm a mesma estrutura. Abaixo, para que serve cada pasta.

**`apps/server/src/modulos/gosto/`**: Servidor: o ponto de entrada do módulo e o que ele faz sem tela.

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

**`apps/server/src/modulos/gosto/i18n/`**: Idiomas: os textos do módulo em português, inglês e espanhol.

- `apps/server/src/modulos/gosto/i18n/en.ts`
- `apps/server/src/modulos/gosto/i18n/es.ts`
- `apps/server/src/modulos/gosto/i18n/index.ts`
- `apps/server/src/modulos/gosto/i18n/pt.ts`

**`apps/server/src/modulos/gosto/jobs/`**: Servidor: tarefas que rodam em segundo plano, na fila.

- `apps/server/src/modulos/gosto/jobs/classificar-item.ts`
- `apps/server/src/modulos/gosto/jobs/ler-seguidores.ts`

**`apps/server/src/modulos/gosto/migracoes/`**: Banco de dados: cria as tabelas do módulo. Roda sozinho quando o servidor liga.

- `apps/server/src/modulos/gosto/migracoes/0001_gosto.sql`

**`apps/server/src/modulos/gosto/providers/`**: Servidor: conversa com serviços de fora (OpenRouter, Apify e parecidos).

- `apps/server/src/modulos/gosto/providers/apify-perfis.ts`

**`apps/server/src/modulos/gosto/routes/`**: Servidor: os endereços da API, isto é, o que a tela pede ao servidor.

- `apps/server/src/modulos/gosto/routes/gosto.ts`

**`apps/web/src/modulos/gosto/`**: Tela: o ponto de entrada do módulo (rotas, menu e encaixes).

- `apps/web/src/modulos/gosto/index.tsx`

**`apps/web/src/modulos/gosto/components/`**: Tela: peças de página usadas pelas telas do módulo.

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

**`apps/web/src/modulos/gosto/i18n/`**: Idiomas: os textos do módulo em português, inglês e espanhol.

- `apps/web/src/modulos/gosto/i18n/en.ts`
- `apps/web/src/modulos/gosto/i18n/es.ts`
- `apps/web/src/modulos/gosto/i18n/pt.ts`

**`apps/web/src/modulos/gosto/lib/`**: Tela: pedidos ao servidor, tipos e cálculos do módulo.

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

**`apps/web/src/modulos/gosto/pages/`**: Tela: as páginas inteiras do módulo.

- `apps/web/src/modulos/gosto/pages/gosto.tsx`

**`docs/modulos/gosto/`**: Esta documentação, em português, inglês e espanhol.

- `docs/modulos/gosto/INSTALAR.es.md`
- `docs/modulos/gosto/INSTALAR.md`
- `docs/modulos/gosto/INSTALL.md`
- `docs/modulos/gosto/README.md`

**`modulos/`**: O cartão de identidade do módulo: nome, versão e de quais módulos ele precisa.

- `modulos/gosto.json`

**`modulos/arquivos/`**: A lista de arquivos do módulo, com a impressão digital de cada um. O comando de verificação usa essa lista.

- `modulos/arquivos/gosto.json`

Total: 95 arquivos.

## Se algo der errado

| O que aparece | O que fazer |
|---|---|
| `O módulo "gosto" precisa do módulo ...` | Instale o módulo que a mensagem pede e rode de novo. |
| `Estes arquivos já existem e são diferentes do zip` | Alguém editou arquivos do módulo. Rode de novo com `--sobrescrever`: o instalador guarda uma cópia dos seus arquivos em `.clonador-backup`. |
| `pnpm modulo verificar gosto` mostra ✗ em "arquivo(s) faltando" | Rode o instalador de novo com o mesmo zip. Ele só recoloca o que falta. |
| O menu não mostra o módulo | Reinicie o servidor e recarregue a página (Cmd+Shift+R). |

## Remover

```bash
pnpm modulo remover gosto
```

O comando apaga só os arquivos que ainda estão como foram instalados. Os dados do módulo continuam no banco, então instalar de novo traz tudo de volta.
