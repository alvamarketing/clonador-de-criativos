# Instalar o módulo Pesquisa (versão 1.16.0)

> Este guia também existe em outros idiomas: [English](INSTALL.md) e [Español](INSTALAR.es.md).

Espie concorrentes e perfis num pedido só: anúncios da Meta Ad Library por palavra, por site ou por página, buscas pela palavra no Google (com leitura das páginas e a síntese do que elas têm em comum) e perfis de redes sociais (Instagram, TikTok, Facebook e YouTube), com leitura por IA, atualização automática e padrões do que funciona.

## Antes de começar

- O Clonador base já está instalado e abre no navegador em http://localhost:5310.
- Este módulo precisa do núcleo **1.9.0** ou mais novo (a versão que está em `package.json`).
- Chaves que ele usa: OpenRouter, Apify, Jev (opcional). Você cola cada uma em Configurações, dentro do app.
- O arquivo que você recebeu se chama `clonador-modulo-pesquisa-1.16.0.zip`. Guarde-o fora da pasta do projeto.
- O comando `pnpm modulo` fala o idioma do seu terminal (português, inglês ou espanhol). Para trocar, use `--idioma pt`, `--idioma en` ou `--idioma es` (por exemplo, `pnpm modulo listar --idioma en`), ou defina a variável `CLONADOR_IDIOMA`.

## Instalar, caminho automático (recomendado)

1. Abra o terminal na pasta do projeto (a pasta que tem o `package.json`).
2. Rode (troque o caminho pelo lugar onde você guardou o zip):

```bash
pnpm modulo instalar ~/Downloads/clonador-modulo-pesquisa-1.16.0.zip
```

3. O comando confere o zip, copia os arquivos para os lugares certos e termina com a lista de verificação. Todas as linhas devem começar com ✓. Quando tudo dá certo, a última linha é: "Próximo passo: reinicie o servidor (Ctrl+C e pnpm dev:all). As tabelas novas nascem sozinhas."
4. Reinicie o servidor: no terminal onde o app roda, aperte `Ctrl+C` e rode `pnpm dev:all` de novo. As tabelas novas do banco nascem sozinhas nessa partida.

## Instalar, caminho manual (sem o comando)

O zip tem a mesma estrutura de pastas do projeto: cada arquivo já está no caminho final. Basta descompactar por cima da pasta do projeto, mesclando as pastas.

1. Mac ou Linux, na pasta do projeto:

```bash
unzip -o ~/Downloads/clonador-modulo-pesquisa-1.16.0.zip -d .
```

   Windows (PowerShell), na pasta do projeto:

```powershell
Expand-Archive -Force $HOME\Downloads\clonador-modulo-pesquisa-1.16.0.zip .
```

2. Reinicie o servidor (`Ctrl+C` e `pnpm dev:all`).
3. Rode a verificação:

```bash
pnpm modulo verificar pesquisa
```

Nenhum arquivo do núcleo do Clonador é editado. O módulo só acrescenta arquivos novos e se encaixa sozinho: o servidor descobre a pasta do módulo ao ligar, e a tela descobre o `index.tsx` dele ao carregar.

## Como confirmar que funcionou

- No terminal, `pnpm modulo verificar pesquisa` termina com "Tudo certo.".
- Com o servidor ligado, `pnpm modulo verificar pesquisa --servidor http://127.0.0.1:3310` confirma que o servidor já carregou o módulo.
- No navegador, o menu lateral passa a mostrar: **Novo pedido**, **Anúncios**, **Google**, **Redes sociais**, **Pessoas e negócios**.
- Ele preenche estes encaixes da tela: `cabecalho`, `menu-rodape`. Onde antes havia um aviso de "módulo não instalado", agora aparece o recurso.

## O que muda no banco de dados

O servidor aplica sozinho, na ordem, estas migrações (cada uma só uma vez): `0001_pesquisa.sql`, `0002_sem_chave_cruzada.sql`, `0003_redes_e_agenda.sql`, `0004_buscas_google.sql`, `0005_etiquetas.sql`, `0006_varredura.sql`, `0007_pais_do_pedido.sql`, `0008_favoritas.sql`, `0009_modelo_de_pagina.sql`, `0010_captura_da_pagina.sql`, `0011_pedidos_sem_leitura.sql`. Elas só criam tabelas novas do módulo. Os dados que você já tem não são apagados.

## Onde cada arquivo vai

Cada arquivo vem no caminho do destino: o zip e a pasta do projeto têm a mesma estrutura. Abaixo, para que serve cada pasta.

**`apps/server/src/modulos/pesquisa/`**: Servidor: o ponto de entrada do módulo e o que ele faz sem tela.

- `apps/server/src/modulos/pesquisa/acoes-anuncios.ts`
- `apps/server/src/modulos/pesquisa/acoes-comum.ts`
- `apps/server/src/modulos/pesquisa/acoes-google.ts`
- `apps/server/src/modulos/pesquisa/acoes-pedidos.ts`
- `apps/server/src/modulos/pesquisa/acoes.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/acompanhados.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/agenda.ts`
- `apps/server/src/modulos/pesquisa/anuncios-analise.ts`
- `apps/server/src/modulos/pesquisa/anuncios.test.ts`
- `apps/server/src/modulos/pesquisa/anuncios.ts`
- `apps/server/src/modulos/pesquisa/atualizacao.ts`
- `apps/server/src/modulos/pesquisa/captura-da-pagina.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/captura-da-pagina.ts`
- `apps/server/src/modulos/pesquisa/coleta.test.ts`
- `apps/server/src/modulos/pesquisa/coleta.ts`
- `apps/server/src/modulos/pesquisa/engajamento.test.ts`
- `apps/server/src/modulos/pesquisa/engajamento.ts`
- `apps/server/src/modulos/pesquisa/estado-jev.test.ts`
- `apps/server/src/modulos/pesquisa/estado-jev.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-chaves.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-chaves.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-conteudo.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-favoritas.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-favoritas.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-tipo.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas-tipo.ts`
- `apps/server/src/modulos/pesquisa/etiquetas.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/etiquetas.ts`
- `apps/server/src/modulos/pesquisa/favoritas.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/google-tipos.ts`
- `apps/server/src/modulos/pesquisa/google.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/google.test.ts`
- `apps/server/src/modulos/pesquisa/google.ts`
- `apps/server/src/modulos/pesquisa/index.ts`
- `apps/server/src/modulos/pesquisa/instrucao-de-escrita.ts`
- `apps/server/src/modulos/pesquisa/integracao.test.ts`
- `apps/server/src/modulos/pesquisa/jobs-por-projeto.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/json-da-resposta.ts`
- `apps/server/src/modulos/pesquisa/leitura-funda.integracao.test.ts`
- `apps/server/src/modulos/pesquisa/modelo-pagina.test.ts`
- `apps/server/src/modulos/pesquisa/modelo-pagina.ts`
- `apps/server/src/modulos/pesquisa/nota.ts`
- `apps/server/src/modulos/pesquisa/pagina-leitura.test.ts`
- `apps/server/src/modulos/pesquisa/pagina-leitura.ts`
- `apps/server/src/modulos/pesquisa/perguntas-pagina.ts`
- `apps/server/src/modulos/pesquisa/precos-retroativos.ts`
- `apps/server/src/modulos/pesquisa/roteiro.test.ts`
- `apps/server/src/modulos/pesquisa/roteiro.ts`
- `apps/server/src/modulos/pesquisa/schema.ts`
- `apps/server/src/modulos/pesquisa/sintese.ts`

**`apps/server/src/modulos/pesquisa/i18n/`**: Idiomas: os textos do módulo em português, inglês e espanhol.

- `apps/server/src/modulos/pesquisa/i18n/en.ts`
- `apps/server/src/modulos/pesquisa/i18n/es.ts`
- `apps/server/src/modulos/pesquisa/i18n/index.ts`
- `apps/server/src/modulos/pesquisa/i18n/pt.ts`

**`apps/server/src/modulos/pesquisa/jobs/`**: Servidor: tarefas que rodam em segundo plano, na fila.

- `apps/server/src/modulos/pesquisa/jobs/baixar-midia.ts`
- `apps/server/src/modulos/pesquisa/jobs/buscar-google.ts`
- `apps/server/src/modulos/pesquisa/jobs/classificar-etiquetas.ts`
- `apps/server/src/modulos/pesquisa/jobs/classificar-publicacao.ts`
- `apps/server/src/modulos/pesquisa/jobs/coletar-anuncios.ts`
- `apps/server/src/modulos/pesquisa/jobs/coletar-perfil.ts`
- `apps/server/src/modulos/pesquisa/jobs/custos-coleta.ts`
- `apps/server/src/modulos/pesquisa/jobs/gerar-modelo.ts`
- `apps/server/src/modulos/pesquisa/jobs/google-comum.ts`
- `apps/server/src/modulos/pesquisa/jobs/ler-publicacao.ts`
- `apps/server/src/modulos/pesquisa/jobs/notas.ts`
- `apps/server/src/modulos/pesquisa/jobs/paginas-google.ts`
- `apps/server/src/modulos/pesquisa/jobs/sintetizar-google.ts`

**`apps/server/src/modulos/pesquisa/migracoes/`**: Banco de dados: cria as tabelas do módulo. Roda sozinho quando o servidor liga.

- `apps/server/src/modulos/pesquisa/migracoes/0001_pesquisa.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0002_sem_chave_cruzada.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0003_redes_e_agenda.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0004_buscas_google.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0005_etiquetas.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0006_varredura.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0007_pais_do_pedido.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0008_favoritas.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0009_modelo_de_pagina.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0010_captura_da_pagina.sql`
- `apps/server/src/modulos/pesquisa/migracoes/0011_pedidos_sem_leitura.sql`

**`apps/server/src/modulos/pesquisa/providers/`**: Servidor: conversa com serviços de fora (OpenRouter, Apify e parecidos).

- `apps/server/src/modulos/pesquisa/providers/apify-anuncios.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-google.test.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-google.ts`
- `apps/server/src/modulos/pesquisa/providers/apify-instagram.ts`
- `apps/server/src/modulos/pesquisa/providers/leitor.test.ts`
- `apps/server/src/modulos/pesquisa/providers/leitor.ts`
- `apps/server/src/modulos/pesquisa/providers/leitura.test.ts`
- `apps/server/src/modulos/pesquisa/providers/leitura.ts`

**`apps/server/src/modulos/pesquisa/redes/`**: Servidor: apoio interno do módulo.

- `apps/server/src/modulos/pesquisa/redes/facebook.ts`
- `apps/server/src/modulos/pesquisa/redes/index.ts`
- `apps/server/src/modulos/pesquisa/redes/instagram.ts`
- `apps/server/src/modulos/pesquisa/redes/redes.test.ts`
- `apps/server/src/modulos/pesquisa/redes/tiktok.ts`
- `apps/server/src/modulos/pesquisa/redes/tipos.ts`
- `apps/server/src/modulos/pesquisa/redes/util.ts`
- `apps/server/src/modulos/pesquisa/redes/youtube.ts`

**`apps/server/src/modulos/pesquisa/routes/`**: Servidor: os endereços da API, isto é, o que a tela pede ao servidor.

- `apps/server/src/modulos/pesquisa/routes/acompanhados.ts`
- `apps/server/src/modulos/pesquisa/routes/analises.ts`
- `apps/server/src/modulos/pesquisa/routes/etiquetas-conteudo.ts`
- `apps/server/src/modulos/pesquisa/routes/etiquetas.ts`
- `apps/server/src/modulos/pesquisa/routes/google.ts`
- `apps/server/src/modulos/pesquisa/routes/pedidos.ts`
- `apps/server/src/modulos/pesquisa/routes/perfis.ts`

**`apps/server/src/modulos/pesquisa/scripts/`**: Servidor: comandos de apoio (importação, manutenção).

- `apps/server/src/modulos/pesquisa/scripts/importar-local.ts`

**`apps/web/src/modulos/pesquisa/`**: Tela: o ponto de entrada do módulo (rotas, menu e encaixes).

- `apps/web/src/modulos/pesquisa/index.tsx`

**`apps/web/src/modulos/pesquisa/components/`**: Tela: peças de página usadas pelas telas do módulo.

- `apps/web/src/modulos/pesquisa/components/acompanhado-card.tsx`
- `apps/web/src/modulos/pesquisa/components/adicionar-rede-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/agenda-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncio-card.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncio-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-blocos.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-grade.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-padroes.tsx`
- `apps/web/src/modulos/pesquisa/components/anuncios-util.ts`
- `apps/web/src/modulos/pesquisa/components/atualizar-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/aviso-demonstracao.tsx`
- `apps/web/src/modulos/pesquisa/components/campo-quantidade.tsx`
- `apps/web/src/modulos/pesquisa/components/canal-card.tsx`
- `apps/web/src/modulos/pesquisa/components/como-funciona.tsx`
- `apps/web/src/modulos/pesquisa/components/cover.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-card.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-estrela.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-juntar-dialog.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-secoes.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-selo.tsx`
- `apps/web/src/modulos/pesquisa/components/etiqueta-tipo.tsx`
- `apps/web/src/modulos/pesquisa/components/filtro-etiquetas.tsx`
- `apps/web/src/modulos/pesquisa/components/format-icon.tsx`
- `apps/web/src/modulos/pesquisa/components/google-bloco-gasto.tsx`
- `apps/web/src/modulos/pesquisa/components/google-busca-card.tsx`
- `apps/web/src/modulos/pesquisa/components/google-captura.tsx`
- `apps/web/src/modulos/pesquisa/components/google-chip-pagina.tsx`
- `apps/web/src/modulos/pesquisa/components/google-filtro-paginas.tsx`
- `apps/web/src/modulos/pesquisa/components/google-modelo.tsx`
- `apps/web/src/modulos/pesquisa/components/google-pagina-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/google-paginas.tsx`
- `apps/web/src/modulos/pesquisa/components/google-painel.tsx`
- `apps/web/src/modulos/pesquisa/components/google-selo-ruido.tsx`
- `apps/web/src/modulos/pesquisa/components/google-selos.tsx`
- `apps/web/src/modulos/pesquisa/components/google-sintese.tsx`
- `apps/web/src/modulos/pesquisa/components/google-varrer.tsx`
- `apps/web/src/modulos/pesquisa/components/historico-lista.tsx`
- `apps/web/src/modulos/pesquisa/components/mix-panel.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-anuncios.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-custo.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-envio.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-google.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-onde.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-opcoes.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-pais.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-rascunhos.ts`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-redes.tsx`
- `apps/web/src/modulos/pesquisa/components/novo-pedido-validacao.ts`
- `apps/web/src/modulos/pesquisa/components/pedido-card.tsx`
- `apps/web/src/modulos/pesquisa/components/pedido-estado.tsx`
- `apps/web/src/modulos/pesquisa/components/pedidos-recentes.tsx`
- `apps/web/src/modulos/pesquisa/components/perfil-card.tsx`
- `apps/web/src/modulos/pesquisa/components/post-card.tsx`
- `apps/web/src/modulos/pesquisa/components/post-sheet.tsx`
- `apps/web/src/modulos/pesquisa/components/publicacoes-da-conta.tsx`
- `apps/web/src/modulos/pesquisa/components/rede-icone.tsx`
- `apps/web/src/modulos/pesquisa/components/redirecionar-lista.tsx`
- `apps/web/src/modulos/pesquisa/components/seletor-de-rede.tsx`

**`apps/web/src/modulos/pesquisa/data/`**: Tela: dados de exemplo do módulo.

- `apps/web/src/modulos/pesquisa/data/demo.ts`

**`apps/web/src/modulos/pesquisa/i18n/`**: Idiomas: os textos do módulo em português, inglês e espanhol.

- `apps/web/src/modulos/pesquisa/i18n/en.ts`
- `apps/web/src/modulos/pesquisa/i18n/es.ts`
- `apps/web/src/modulos/pesquisa/i18n/pt.ts`

**`apps/web/src/modulos/pesquisa/lib/`**: Tela: pedidos ao servidor, tipos e cálculos do módulo.

- `apps/web/src/modulos/pesquisa/lib/analise.ts`
- `apps/web/src/modulos/pesquisa/lib/api-etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/api-google.ts`
- `apps/web/src/modulos/pesquisa/lib/api.ts`
- `apps/web/src/modulos/pesquisa/lib/bloqueio.ts`
- `apps/web/src/modulos/pesquisa/lib/etiquetas.test.ts`
- `apps/web/src/modulos/pesquisa/lib/etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/filtro-etiqueta.ts`
- `apps/web/src/modulos/pesquisa/lib/google-captura.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-captura.ts`
- `apps/web/src/modulos/pesquisa/lib/google-modelo.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-modelo.ts`
- `apps/web/src/modulos/pesquisa/lib/google-varredura.test.ts`
- `apps/web/src/modulos/pesquisa/lib/google-varredura.ts`
- `apps/web/src/modulos/pesquisa/lib/google.ts`
- `apps/web/src/modulos/pesquisa/lib/grupo-etiquetas.ts`
- `apps/web/src/modulos/pesquisa/lib/novo-pedido.test.ts`
- `apps/web/src/modulos/pesquisa/lib/novo-pedido.ts`
- `apps/web/src/modulos/pesquisa/lib/queries.ts`
- `apps/web/src/modulos/pesquisa/lib/redes.test.ts`
- `apps/web/src/modulos/pesquisa/lib/redes.ts`
- `apps/web/src/modulos/pesquisa/lib/types.ts`

**`apps/web/src/modulos/pesquisa/pages/`**: Tela: as páginas inteiras do módulo.

- `apps/web/src/modulos/pesquisa/pages/acompanhado.tsx`
- `apps/web/src/modulos/pesquisa/pages/google.tsx`
- `apps/web/src/modulos/pesquisa/pages/novo.tsx`
- `apps/web/src/modulos/pesquisa/pages/perfil.tsx`
- `apps/web/src/modulos/pesquisa/pages/redes.tsx`

**`apps/web/src/modulos/pesquisa/pages/anuncios/`**: Tela: as páginas inteiras do módulo.

- `apps/web/src/modulos/pesquisa/pages/anuncios/index.tsx`
- `apps/web/src/modulos/pesquisa/pages/anuncios/pedido.tsx`

**`apps/web/src/modulos/pesquisa/pages/concorrentes/`**: Tela: as páginas inteiras do módulo.

- `apps/web/src/modulos/pesquisa/pages/concorrentes/concorrente.tsx`
- `apps/web/src/modulos/pesquisa/pages/concorrentes/google-busca.tsx`

**`apps/web/src/modulos/pesquisa/pages/etiquetas/`**: Tela: as páginas inteiras do módulo.

- `apps/web/src/modulos/pesquisa/pages/etiquetas/etiqueta.tsx`
- `apps/web/src/modulos/pesquisa/pages/etiquetas/index.tsx`

**`docs/modulos/pesquisa/`**: Esta documentação, em português, inglês e espanhol.

- `docs/modulos/pesquisa/INSTALAR.es.md`
- `docs/modulos/pesquisa/INSTALAR.md`
- `docs/modulos/pesquisa/INSTALL.md`

**`modulos/`**: O cartão de identidade do módulo: nome, versão e de quais módulos ele precisa.

- `modulos/pesquisa.json`

**`modulos/arquivos/`**: A lista de arquivos do módulo, com a impressão digital de cada um. O comando de verificação usa essa lista.

- `modulos/arquivos/pesquisa.json`

Total: 203 arquivos.

## Se algo der errado

| O que aparece | O que fazer |
|---|---|
| `O módulo "pesquisa" precisa do módulo ...` | Instale o módulo que a mensagem pede e rode de novo. |
| `Estes arquivos já existem e são diferentes do zip` | Alguém editou arquivos do módulo. Rode de novo com `--sobrescrever`: o instalador guarda uma cópia dos seus arquivos em `.clonador-backup`. |
| `pnpm modulo verificar pesquisa` mostra ✗ em "arquivo(s) faltando" | Rode o instalador de novo com o mesmo zip. Ele só recoloca o que falta. |
| O menu não mostra o módulo | Reinicie o servidor e recarregue a página (Cmd+Shift+R). |

## Remover

```bash
pnpm modulo remover pesquisa
```

O comando apaga só os arquivos que ainda estão como foram instalados. Os dados do módulo continuam no banco, então instalar de novo traz tudo de volta.
