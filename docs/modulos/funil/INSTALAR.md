# Instalar o módulo Funil (versão 1.4.0)

> Este guia também existe em outros idiomas: [English](INSTALL.md) e [Español](INSTALAR.es.md).

Escolha uma pessoa ou empresa (a página dela na Biblioteca de Anúncios) e veja, com o custo à vista, o funil completo dela: para onde cada anúncio leva, o que cada página de venda diz, o que o Google mostra, e um resumo de quem é o lead, dos argumentos e do caminho. Também mapeia os concorrentes de uma palavra, pelos anúncios da Meta que quem sustenta mais criativos por mais tempo mostra, ou pela busca no Google.

## Antes de começar

- O Clonador base já está instalado e abre no navegador em http://localhost:5310.
- Este módulo precisa de: **Pesquisa**. Para ver o que já está instalado, rode `pnpm modulo listar`.
- O módulo **Pesquisa** precisa estar na versão **1.16.0** ou mais nova. Se o seu estiver mais antigo, instale primeiro o zip novo dele.
- Este módulo precisa do núcleo **1.8.0** ou mais novo (a versão que está em `package.json`).
- Chaves que ele usa: Apify, OpenRouter, Jev (opcional). Você cola cada uma em Configurações, dentro do app.
- O arquivo que você recebeu se chama `clonador-modulo-funil-1.4.0.zip`. Guarde-o fora da pasta do projeto.
- O comando `pnpm modulo` fala o idioma do seu terminal (português, inglês ou espanhol). Para trocar, use `--idioma pt`, `--idioma en` ou `--idioma es` (por exemplo, `pnpm modulo listar --idioma en`), ou defina a variável `CLONADOR_IDIOMA`.

## Instalar, caminho automático (recomendado)

1. Abra o terminal na pasta do projeto (a pasta que tem o `package.json`).
2. Rode (troque o caminho pelo lugar onde você guardou o zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-funil-1.4.0.zip
```

3. O comando confere o zip, copia os arquivos para os lugares certos e termina com a lista de verificação. Todas as linhas devem começar com ✓. Quando tudo dá certo, a última linha é: "Próximo passo: reinicie o servidor (Ctrl+C e pnpm dev:all). As tabelas novas nascem sozinhas."
4. Reinicie o servidor: no terminal onde o app roda, aperte `Ctrl+C` e rode `pnpm dev:all` de novo. As tabelas novas do banco nascem sozinhas nessa partida.

## Instalar, caminho manual (sem o comando)

O zip tem a mesma estrutura de pastas do projeto: cada arquivo já está no caminho final. Basta descompactar por cima da pasta do projeto, mesclando as pastas.

1. Mac ou Linux, na pasta do projeto:

```bash
unzip -o ~/Downloads/clonador-modulo-funil-1.4.0.zip -d .
```

   Windows (PowerShell), na pasta do projeto:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-funil-1.4.0.zip .
```

2. Reinicie o servidor (`Ctrl+C` e `pnpm dev:all`).
3. Rode a verificação:

```bash
pnpm modulo verificar funil
```

Nenhum arquivo do núcleo do Clonador é editado. O módulo só acrescenta arquivos novos e se encaixa sozinho: o servidor descobre a pasta do módulo ao ligar, e a tela descobre o `index.tsx` dele ao carregar.

## Como confirmar que funcionou

- No terminal, `pnpm modulo verificar funil` termina com "Tudo certo.".
- Com o servidor ligado, `pnpm modulo verificar funil --servidor http://127.0.0.1:3310` confirma que o servidor já carregou o módulo.
- No navegador, o menu lateral passa a mostrar: **Funil**, **Novo funil**.

## O que muda no banco de dados

O servidor aplica sozinho, na ordem, estas migrações (cada uma só uma vez): `0001_funil.sql`, `0002_funil_anuncios.sql`. Elas só criam tabelas novas do módulo. Os dados que você já tem não são apagados.

## Onde cada arquivo vai

Cada arquivo vem no caminho do destino: o zip e a pasta do projeto têm a mesma estrutura. Abaixo, para que serve cada pasta.

**`apps/server/src/modulos/funil/`**: Servidor: o ponto de entrada do módulo e o que ele faz sem tela.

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

**`apps/server/src/modulos/funil/i18n/`**: Idiomas: os textos do módulo em português, inglês e espanhol.

- `apps/server/src/modulos/funil/i18n/en.ts`
- `apps/server/src/modulos/funil/i18n/es.ts`
- `apps/server/src/modulos/funil/i18n/index.ts`
- `apps/server/src/modulos/funil/i18n/pt.ts`

**`apps/server/src/modulos/funil/jobs/`**: Servidor: tarefas que rodam em segundo plano, na fila.

- `apps/server/src/modulos/funil/jobs/avancar.ts`
- `apps/server/src/modulos/funil/jobs/transparencia.ts`

**`apps/server/src/modulos/funil/migracoes/`**: Banco de dados: cria as tabelas do módulo. Roda sozinho quando o servidor liga.

- `apps/server/src/modulos/funil/migracoes/0001_funil.sql`
- `apps/server/src/modulos/funil/migracoes/0002_funil_anuncios.sql`

**`apps/server/src/modulos/funil/providers/`**: Servidor: conversa com serviços de fora (OpenRouter, Apify e parecidos).

- `apps/server/src/modulos/funil/providers/apify-transparencia.ts`

**`apps/server/src/modulos/funil/routes/`**: Servidor: os endereços da API, isto é, o que a tela pede ao servidor.

- `apps/server/src/modulos/funil/routes/funis.ts`

**`apps/web/src/modulos/funil/`**: Tela: o ponto de entrada do módulo (rotas, menu e encaixes).

- `apps/web/src/modulos/funil/index.tsx`

**`apps/web/src/modulos/funil/components/`**: Tela: peças de página usadas pelas telas do módulo.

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

**`apps/web/src/modulos/funil/i18n/`**: Idiomas: os textos do módulo em português, inglês e espanhol.

- `apps/web/src/modulos/funil/i18n/en.ts`
- `apps/web/src/modulos/funil/i18n/es.ts`
- `apps/web/src/modulos/funil/i18n/pt.ts`

**`apps/web/src/modulos/funil/lib/`**: Tela: pedidos ao servidor, tipos e cálculos do módulo.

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

**`apps/web/src/modulos/funil/pages/`**: Tela: as páginas inteiras do módulo.

- `apps/web/src/modulos/funil/pages/funil.tsx`
- `apps/web/src/modulos/funil/pages/funis.tsx`
- `apps/web/src/modulos/funil/pages/novo.tsx`

**`docs/modulos/funil/`**: Esta documentação, em português, inglês e espanhol.

- `docs/modulos/funil/INSTALAR.es.md`
- `docs/modulos/funil/INSTALAR.md`
- `docs/modulos/funil/INSTALL.md`
- `docs/modulos/funil/README.md`

**`modulos/`**: O cartão de identidade do módulo: nome, versão e de quais módulos ele precisa.

- `modulos/funil.json`

**`modulos/arquivos/`**: A lista de arquivos do módulo, com a impressão digital de cada um. O comando de verificação usa essa lista.

- `modulos/arquivos/funil.json`

Total: 97 arquivos.

## Se algo der errado

| O que aparece | O que fazer |
|---|---|
| `O módulo "funil" precisa do módulo ...` | Instale o módulo que a mensagem pede e rode de novo. |
| `Estes arquivos já existem e são diferentes do zip` | Alguém editou arquivos do módulo. Rode de novo com `--sobrescrever`: o instalador guarda uma cópia dos seus arquivos em `.clonador-backup`. |
| `pnpm modulo verificar funil` mostra ✗ em "arquivo(s) faltando" | Rode o instalador de novo com o mesmo zip. Ele só recoloca o que falta. |
| O menu não mostra o módulo | Reinicie o servidor e recarregue a página (Cmd+Shift+R). |

## Remover

```bash
pnpm modulo remover funil
```

O comando apaga só os arquivos que ainda estão como foram instalados. Os dados do módulo continuam no banco, então instalar de novo traz tudo de volta.
