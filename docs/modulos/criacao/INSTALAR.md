# Instalar o módulo Criação (versão 1.3.1)

> Este guia também existe em outros idiomas: [English](INSTALL.md) e [Español](INSTALAR.es.md).

Crie as suas peças a partir do que a Pesquisa achou: marcas e materiais, textos novos, imagens e a lista de criativos.

## Antes de começar

- O Clonador base já está instalado e abre no navegador em http://localhost:5310.
- Este módulo precisa de: **Pesquisa**. Para ver o que já está instalado, rode `pnpm modulo listar`.
- O módulo **Pesquisa** precisa estar na versão **1.9.0** ou mais nova. Se o seu estiver mais antigo, instale primeiro o zip novo dele.
- Este módulo precisa do núcleo **1.7.0** ou mais novo (a versão que está em `package.json`).
- Chaves que ele usa: OpenRouter. Você cola cada uma em Configurações, dentro do app.
- O arquivo que você recebeu se chama `clonador-modulo-criacao-1.3.1.zip`. Guarde-o fora da pasta do projeto.
- O comando `pnpm modulo` fala o idioma do seu terminal (português, inglês ou espanhol). Para trocar, use `--idioma pt`, `--idioma en` ou `--idioma es` (por exemplo, `pnpm modulo listar --idioma en`), ou defina a variável `CLONADOR_IDIOMA`.

## Instalar, caminho automático (recomendado)

1. Abra o terminal na pasta do projeto (a pasta que tem o `package.json`).
2. Rode (troque o caminho pelo lugar onde você guardou o zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-criacao-1.3.1.zip
```

3. O comando confere o zip, copia os arquivos para os lugares certos e termina com a lista de verificação. Todas as linhas devem começar com ✓. Quando tudo dá certo, a última linha é: "Próximo passo: reinicie o servidor (Ctrl+C e pnpm dev:all). As tabelas novas nascem sozinhas."
4. Reinicie o servidor: no terminal onde o app roda, aperte `Ctrl+C` e rode `pnpm dev:all` de novo. As tabelas novas do banco nascem sozinhas nessa partida.

## Instalar, caminho manual (sem o comando)

O zip tem a mesma estrutura de pastas do projeto: cada arquivo já está no caminho final. Basta descompactar por cima da pasta do projeto, mesclando as pastas.

1. Mac ou Linux, na pasta do projeto:

```bash
unzip -o ~/Downloads/clonador-modulo-criacao-1.3.1.zip -d .
```

   Windows (PowerShell), na pasta do projeto:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-criacao-1.3.1.zip .
```

2. Reinicie o servidor (`Ctrl+C` e `pnpm dev:all`).
3. Rode a verificação:

```bash
pnpm modulo verificar criacao
```

Nenhum arquivo do núcleo do Clonador é editado. O módulo só acrescenta arquivos novos e se encaixa sozinho: o servidor descobre a pasta do módulo ao ligar, e a tela descobre o `index.tsx` dele ao carregar.

## Como confirmar que funcionou

- No terminal, `pnpm modulo verificar criacao` termina com "Tudo certo.".
- Com o servidor ligado, `pnpm modulo verificar criacao --servidor http://127.0.0.1:3310` confirma que o servidor já carregou o módulo.
- No navegador, o menu lateral passa a mostrar: **Criativos**, **Marcas e materiais**.
- Ele preenche estes encaixes da tela: `pesquisa:clonar`, `pesquisa:novo-pedido-marca`. Onde antes havia um aviso de "módulo não instalado", agora aparece o recurso.

## O que muda no banco de dados

O servidor aplica sozinho, na ordem, estas migrações (cada uma só uma vez): `0001_criacao.sql`. Elas só criam tabelas novas do módulo. Os dados que você já tem não são apagados.

## Onde cada arquivo vai

Cada arquivo vem no caminho do destino: o zip e a pasta do projeto têm a mesma estrutura. Abaixo, para que serve cada pasta.

**`apps/server/src/modulos/criacao/`**: Servidor: o ponto de entrada do módulo e o que ele faz sem tela.

- `apps/server/src/modulos/criacao/index.ts`
- `apps/server/src/modulos/criacao/integracao.test.ts`
- `apps/server/src/modulos/criacao/schema.ts`
- `apps/server/src/modulos/criacao/zip.ts`

**`apps/server/src/modulos/criacao/geracao/`**: Servidor: apoio interno do módulo.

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

**`apps/server/src/modulos/criacao/i18n/`**: Idiomas: os textos do módulo em português, inglês e espanhol.

- `apps/server/src/modulos/criacao/i18n/en.ts`
- `apps/server/src/modulos/criacao/i18n/es.ts`
- `apps/server/src/modulos/criacao/i18n/index.ts`
- `apps/server/src/modulos/criacao/i18n/pt.ts`

**`apps/server/src/modulos/criacao/jobs/`**: Servidor: tarefas que rodam em segundo plano, na fila.

- `apps/server/src/modulos/criacao/jobs/gerar-imagem.ts`

**`apps/server/src/modulos/criacao/migracoes/`**: Banco de dados: cria as tabelas do módulo. Roda sozinho quando o servidor liga.

- `apps/server/src/modulos/criacao/migracoes/0001_criacao.sql`

**`apps/server/src/modulos/criacao/routes/`**: Servidor: os endereços da API, isto é, o que a tela pede ao servidor.

- `apps/server/src/modulos/criacao/routes/clones.ts`
- `apps/server/src/modulos/criacao/routes/marcas.ts`

**`apps/web/src/modulos/criacao/`**: Tela: o ponto de entrada do módulo (rotas, menu e encaixes).

- `apps/web/src/modulos/criacao/index.tsx`

**`apps/web/src/modulos/criacao/components/`**: Tela: peças de página usadas pelas telas do módulo.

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

**`apps/web/src/modulos/criacao/i18n/`**: Idiomas: os textos do módulo em português, inglês e espanhol.

- `apps/web/src/modulos/criacao/i18n/en.ts`
- `apps/web/src/modulos/criacao/i18n/es.ts`
- `apps/web/src/modulos/criacao/i18n/pt.ts`

**`apps/web/src/modulos/criacao/lib/`**: Tela: pedidos ao servidor, tipos e cálculos do módulo.

- `apps/web/src/modulos/criacao/lib/api.ts`
- `apps/web/src/modulos/criacao/lib/queries.ts`
- `apps/web/src/modulos/criacao/lib/types.ts`

**`apps/web/src/modulos/criacao/pages/`**: Tela: as páginas inteiras do módulo.

- `apps/web/src/modulos/criacao/pages/criativos.tsx`
- `apps/web/src/modulos/criacao/pages/marcas.tsx`

**`apps/web/src/modulos/criacao/pages/clonar/`**: Tela: as páginas inteiras do módulo.

- `apps/web/src/modulos/criacao/pages/clonar/index.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-custo.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-marca.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-referencia.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-resultado.tsx`
- `apps/web/src/modulos/criacao/pages/clonar/passo-textos.tsx`

**`docs/modulos/criacao/`**: Esta documentação, em português, inglês e espanhol.

- `docs/modulos/criacao/INSTALAR.es.md`
- `docs/modulos/criacao/INSTALAR.md`
- `docs/modulos/criacao/INSTALL.md`

**`modulos/`**: O cartão de identidade do módulo: nome, versão e de quais módulos ele precisa.

- `modulos/criacao.json`

**`modulos/arquivos/`**: A lista de arquivos do módulo, com a impressão digital de cada um. O comando de verificação usa essa lista.

- `modulos/arquivos/criacao.json`

Total: 54 arquivos.

## Se algo der errado

| O que aparece | O que fazer |
|---|---|
| `O módulo "criacao" precisa do módulo ...` | Instale o módulo que a mensagem pede e rode de novo. |
| `Estes arquivos já existem e são diferentes do zip` | Alguém editou arquivos do módulo. Rode de novo com `--sobrescrever`: o instalador guarda uma cópia dos seus arquivos em `.clonador-backup`. |
| `pnpm modulo verificar criacao` mostra ✗ em "arquivo(s) faltando" | Rode o instalador de novo com o mesmo zip. Ele só recoloca o que falta. |
| O menu não mostra o módulo | Reinicie o servidor e recarregue a página (Cmd+Shift+R). |

## Remover

```bash
pnpm modulo remover criacao
```

O comando apaga só os arquivos que ainda estão como foram instalados. Os dados do módulo continuam no banco, então instalar de novo traz tudo de volta.
