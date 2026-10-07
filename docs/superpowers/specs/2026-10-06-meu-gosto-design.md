# Meu gosto: o histórico do Instagram vira o perfil do que a pessoa consome

Desenho de 6 de outubro de 2026. Pedido do Tai ("monta isso pra gente, vamos fazer um teste"), com as ressalvas dele incorporadas abaixo.
Módulo novo `gosto` (nome na tela: "Meu gosto"), que depende da Pesquisa (usa o mesmo grupo de menu).

## Para que serve

A pessoa exporta do Instagram o arquivo "Suas atividades" (zip em JSON) e sobe no app. Tudo o que ela curtiu, salvou, comentou e viu vira
uma lista de contas e um retrato do que ela consome: formatos, temas, aberturas, hashtags, contas que mais pesam. Quem interage com
um conteúdo é porque ele chamou atenção, então o retrato mostra o que atrai essa pessoa.

Uso previsto pelo Tai: o histórico dele próprio, e o histórico de cada cliente (o cliente exporta e manda o zip, que sobe no projeto do
cliente: cada projeto tem o seu).

Limite que a tela diz com todas as letras: o que a pessoa consome não é o que o público dos clientes dela consome. Serve para quem quer
atrair gente parecida com ela.

## O que o arquivo traz (conferido em 6 de outubro de 2026, com o arquivo do Tai)

22 arquivos JSON, sem mensagens, sem lista de seguidos e sem dados pessoais. 995 interações em 12 meses (curtidas, salvos, stories e vistos), mais 37 comentários.

- `your_instagram_activity/likes/liked_posts.json`: curtidas em posts e reels (278).
- `your_instagram_activity/saved/saved_posts.json`: salvos (107). `saved_collections.json` só tem os nomes das coleções (ignorar).
- `your_instagram_activity/story_interactions/story_likes.json`: curtidas em stories (323), sem legenda.
- `your_instagram_activity/story_interactions/stories_viewed.json`: na prática são reels vistos, só dos últimos 30 dias (248).
- `ads_information/ads_and_topics/posts_viewed.json` e `videos_watched.json`: posts e vídeos vistos nas últimas semanas (19 e 20).
- `your_instagram_activity/comments/post_comments_*.json`, `reels_comments.json`, `hype.json`: comentários da pessoa (37).
- Ignorar: anúncios vistos, preferências de anúncio, anunciantes, `liked_comments.json`, enquetes, perguntas, sliders, reações.

Nada traz o vídeo ou a imagem, o tempo assistido nem quem a pessoa segue. O número de seguidores de cada conta também não vem.

### Formato dos itens (valores de exemplo inventados)

Curtidas, salvos, reels vistos, posts vistos e vídeos assistidos: um array de itens.

```json
{
  "timestamp": 1791281766,
  "media": [],
  "label_values": [
    { "label": "URL", "value": "https://www.instagram.com/reel/AbC123/", "href": "https://www.instagram.com/reel/AbC123/" },
    { "label": "Legenda", "value": "Texto da legenda" },
    { "label": "Título", "value": "" },
    { "title": "Hashtags", "dict": [ { "dict": [ { "label": "Nome", "value": "marketingdigital" } ], "title": "" } ] },
    { "title": "Dono", "dict": [ { "dict": [
        { "label": "URL", "value": "https://exemplo.com" },
        { "label": "Nome", "value": "Maria Exemplo | Marketing" },
        { "label": "Nome de usuário", "value": "maria.exemplo" } ], "title": "" } ] },
    { "title": "Parceiro de marca", "dict": [] }
  ],
  "fbid": "17900000000000000"
}
```

Curtida em story: igual, mas só com `URL` (`https://www.instagram.com/stories/<usuario>/<id>`), `Hashtags` e `Dono` (sem `Legenda`).
Em `posts_viewed.json` e `videos_watched.json` há também `URL pública da Biblioteca de Anúncios` e `Perfil do parceiro de marca`: ignorar.

Comentários: três formatos.

```json
// post_comments_1.json: um array
[ { "media_list_data": [{ "uri": "" }], "string_map_data": { "Comment": { "value": "texto" }, "Media Owner": { "value": "usuario" }, "Time": { "timestamp": 1791146626 } } } ]
// reels_comments.json: { "comments_reels_comments": [ { "string_map_data": { ... mesmo ... } } ] }
// hype.json: { "comments_story_comments": [ { "media_list_data": [...], "string_map_data": { ... mesmo ... } } ] }
```

**Defeito de codificação do Instagram:** todos os textos vêm com a acentuação quebrada (UTF-8 lido como Latin-1: `HÃ¡ 14 anos`, `Ã£`, emojis como `ð\u009f...`).
O importador conserta com `Buffer.from(s, "latin1").toString("utf8")` quando o texto tem esse padrão e o resultado não tem `�`.

**Idioma dos rótulos:** os rótulos (`Legenda`, `Dono`, `Nome de usuário`) seguem o idioma da conta que exportou. Só o português está conferido.
Para en e es o importador tenta os rótulos mais prováveis (`Caption`, `Owner`, `Username`, `Name`; `Descripción`/`Pie de foto`, `Propietario`,
`Nombre de usuario`, `Nombre`) e, se nada casar, usa a forma da estrutura (o item que tem `dict` aninhado com URL, nome e usuário é o dono; a legenda é o
texto mais longo que não é URL). Isso fica anotado como **não conferido ao vivo**.

## Princípios

1. **Privacidade.** O zip nunca é guardado. Só ficam links, legendas, hashtags, @ e nomes de contas públicas, datas e tipos de interação. O texto dos
   comentários da pessoa NÃO é guardado (só que comentou, em qual conta e quando). Há "Apagar meus dados" que remove tudo do projeto.
2. **Nada gasta sem a pessoa clicar.** Importar e ordenar é grátis. Ler seguidores (Apify) e classificar o conteúdo (Jev) mostram o custo no ícone
   do cifrão antes e só rodam no clique, respeitando o limite diário. Nenhum teste automático chama serviço real.
3. **A sugestão nunca decide.** O app sugere "Interesse" ou "Relação" com os motivos à vista; quem decide é a pessoa. Decisão da pessoa nunca é
   sobrescrita por nova sugestão nem pela reimportação.
4. **Inspiração, não cópia.** Frases de exemplo são rotuladas "referência, não copie".
5. Sem biblioteca nova (o servidor tem 6 dependências e continua com 6): zip lido com `node:zlib`.

## Dados (migração `0001_gosto.sql` do módulo, tabelas com prefixo `gosto_`, sempre com `espaco_id` = projeto)

- `gosto_arquivos`: `id`, `espaco_id`, `nome`, `tamanho_bytes`, `importado_em`, `periodo_inicio`, `periodo_fim`, `itens_total`, `itens_novos`. Um por importação (histórico das importações).
- `gosto_contas`: `id`, `espaco_id`, `usuario` (minúsculo, sem @), `nome`, `seguidores` int nulo, `seguidores_em` timestamptz nulo,
  `seguidores_status` text nulo (`ok` ou `nao_encontrada`), `empresa` bool nulo, `verificada` bool nulo, `privada` bool nulo, `categoria` text nulo,
  `contagens` jsonb (chaves `curtida`, `salvo`, `story_curtido`, `visto`, `post_visto`, `video_assistido`, `comentario`), `pontos` numeric(10,2),
  `ultima_interacao` timestamptz, `sugestao` text nulo (`interesse` ou `relacao`), `sugestao_motivos` jsonb (lista de códigos),
  `decisao` text nulo (`interesse`, `relacao` ou `ignorar`), `decidida_em`. Único: (`espaco_id`, `usuario`).
- `gosto_itens`: `id`, `espaco_id`, `conta_id` (apaga em cascata), `tipo` (os mesmos 7 das contagens), `formato` (`reel`, `post`, `story`, `outro`),
  `url` (para comentário: `comentario:<timestamp>:<hash curto do texto>`), `interagiu_em` timestamptz, `legenda` text (vazio se não há),
  `hashtags` jsonb (lista), `classificacao` jsonb nulo (`{ natureza, labels: { dimensao: { valor, confianca } }, modelo }`), `classificado_em` nulo,
  `classificando_em` nulo (carimbo de "na fila", vale 20 minutos). Único: (`espaco_id`, `tipo`, `url`).

Reimportar: itens e contas entram por upsert; as contagens, os pontos e a última interação são recalculados a partir dos itens; `decisao`, `seguidores*`
e a classificação dos itens existentes são preservados.

## Pontos e sugestão (funções puras, com testes)

Pesos por interação: `salvo` 3, `comentario` 2,5, `curtida` 2, `story_curtido` 1,5, `visto` 1, `post_visto` 0,5, `video_assistido` 0,5.
`pontos` da conta = soma dos pesos.

Sugestão: pontuação de **proximidade** (positiva = relação, negativa = interesse), cada sinal com um código de motivo.

| Sinal (código) | Condição | Pontos |
|---|---|---|
| `poucos_seguidores` | seguidores conhecidos: < 1.000 / < 5.000 / < 20.000 | +3 / +2 / +1 |
| `muitos_seguidores` | seguidores ≥ 100.000 / ≥ 1.000.000 | -2 / -3 |
| `verificada` | conta verificada | -2 |
| `conta_de_negocio` | conta de empresa | -1 |
| `curte_os_stories` | stories curtidos ≥ 5 e ≥ 3 vezes (curtidas + salvos) | +2 |
| `voce_comentou` | comentou ≥ 1 vez e seguidores < 20.000 (ou desconhecidos) | +1 |
| `conteudo_pessoal` | ≥ 2 itens classificados e ≥ 50% com natureza `relato_pessoal` | +3 |
| `conteudo_profissional` | ≥ 3 itens classificados e ≤ 10% `relato_pessoal` | -1 |
| `salvou_conteudo` | salvou ≥ 2 vezes | -2 |

Soma ≥ 3 sugere `relacao`; soma ≤ -1 sugere `interesse`; entre os dois não há sugestão. Sem nenhum sinal, sem sugestão.
Os limites ficam em constantes nomeadas num só arquivo (`sugestao.ts`) para o Tai ajustar depois de ver com dados reais.
A sugestão é recalculada depois de importar, de ler seguidores e de classificar; só grava em `sugestao` e `sugestao_motivos`.
**Classe efetiva** = `decisao` se houver, senão `sugestao` se houver, senão "sem decisão".

## Trabalhos pagos (tarefas da fila)

### Ler seguidores (`gosto_ler_seguidores`)
Ator `apify~instagram-profile-scraper` (já usado pela Pesquisa, US$ 0,0026 por perfil), em lotes de até 50 usuários por execução, com teto de gasto
da execução. Guarda `seguidores`, `nome`, `empresa` (`isBusinessAccount`), `verificada` (`verified`), `privada` (`private`), `categoria`
(`businessCategoryName`). Conta que não volta no resultado ganha `seguidores_em = agora` e `seguidores_status = nao_encontrada` (não é cobrada de novo).
Custo gravado como `apify` / `coletar:<runId>` (o mesmo padrão que a conferência de custos do núcleo já corrige depois).
Escopos da estimativa e do pedido: `recorrentes` (contas com 2 ou mais interações, sem seguidores lidos; no arquivo do Tai são 139, cerca de US$ 0,36) ou
`todas` (as sem seguidores lidos; 453, cerca de US$ 1,18).

### Classificar o conteúdo (`gosto_classificar_item`, uma tarefa por item)
Só itens com legenda de 15 caracteres ou mais e sem classificação. O Jev recebe a legenda (até 1.500 caracteres) e o formato, e responde:
`natureza` (`relato_pessoal`, `ensina`, `opiniao_ou_noticia`, `entretenimento`, `divulgacao_ou_venda`, `outro`) mais as 8 dimensões que a Pesquisa já usa
(`tema`, `abertura`, `mecanismo`, `estrutura`, `evidencia`, `emocao`, `especificidade`, `cta`), com as MESMAS chaves de opção da Pesquisa, para reaproveitar
os rótulos traduzidos. Confiança abaixo de 0,6 vira `incerto`. Custo estimado de US$ 0,0003 por item no desenho (cerca de US$ 0,30 as 995); medido depois: US$ 0,00012 por item (US$ 0,0943 para 799), então o código usa US$ 0,00015. Custo gravado como `jev` / `classificar_gosto`. O Jev nunca recebe @, nome nem número de seguidores.

## API (todas sob `/api/gosto`, o projeto vem do cabeçalho `X-Projeto` como no resto do app)

Tipos compartilhados (o servidor e a tela escrevem a mesma forma):

```ts
type Classe = "interesse" | "relacao" | "ignorar"
type TipoInteracao = "curtida" | "salvo" | "story_curtido" | "visto" | "post_visto" | "video_assistido" | "comentario"
type MotivoSugestao = "poucos_seguidores" | "muitos_seguidores" | "verificada" | "conta_de_negocio" | "curte_os_stories" | "voce_comentou" | "conteudo_pessoal" | "conteudo_profissional" | "salvou_conteudo"

interface ContaGosto {
  id: string
  usuario: string
  nome: string | null
  seguidores: number | null
  seguidoresStatus: "ok" | "nao_encontrada" | null
  empresa: boolean | null
  verificada: boolean | null
  contagens: Partial<Record<TipoInteracao, number>>
  interacoes: number            // soma das contagens
  pontos: number
  ultimaInteracao: string | null // ISO
  classificados: number          // itens da conta já classificados
  pessoalPct: number | null      // 0 a 100, só se classificados >= 1
  sugestao: "interesse" | "relacao" | null
  motivos: MotivoSugestao[]
  decisao: Classe | null
  classe: Classe | null          // efetiva: decisao ?? sugestao
}

interface Estimativa {            // mesmo desenho da estimativa do Funil, para a tela reaproveitar o cifrão
  etapas: { id: string; rotulo: string; usd: number; detalhe: string }[]
  totalUsd: number
  hojeUsd: number
  orcamentoUsdDia: number
  chaves: { apify: boolean; jev: boolean }
  quantidade: number              // contas ou itens que o pedido alcança
}
```

| Rota | O que faz |
|---|---|
| `POST /gosto/importar` | `multipart/form-data` com `arquivo` (.zip). Até 150 MB. Lê só os JSONs que importam. Resposta `{ arquivoId, itens: { total, novos }, contas: { total, novas }, periodo: { inicio, fim }, ignorados: string[] }`. Erros em português claro: não é zip; não achou arquivos de atividade; veio em HTML (mensagem diz como exportar em JSON); grande demais (mensagem diz para escolher só "Suas atividades"). |
| `GET /gosto/estado` | `{ arquivo: { id, nome, importadoEm, periodoInicio, periodoFim, itens, contas } \| null, resumo: { contas, interesse, relacao, ignorar, semDecisao, comSugestao, comSeguidores, semSeguidoresLidos, recorrentesSemSeguidores }, classificacao: { elegiveis, feitos }, trabalhando: { seguidores: boolean, classificacao: boolean }, chaves: { apify, jev } }` |
| `GET /gosto/contas` | Query: `ordem` (`seguidores` padrão, `pontos`, `interacoes`, `recentes`), `classe` (`todas` padrão, `interesse`, `relacao`, `ignorar`, `sem_decisao`; vale a classe EFETIVA, e `sem_decisao` é a que não tem nem decisão nem sugestão), `q` (busca em @ e nome), `limite` (500 padrão, máximo 1000). Resposta `{ contas: ContaGosto[], total: number }`. Seguidores desconhecidos vão para o fim quando a ordem é por seguidores. |
| `PATCH /gosto/contas/:id` | Corpo `{ decisao: Classe \| null }`. Devolve a conta. Outro projeto: 404. |
| `POST /gosto/contas/decisao` | Corpo `{ aceitarSugestoes: true }`: grava `decisao = sugestao` nas contas sem decisão que têm sugestão. Devolve `{ alteradas: number }`. |
| `GET /gosto/seguidores/estimativa?escopo=recorrentes\|todas` | `Estimativa` |
| `POST /gosto/seguidores` | Corpo `{ escopo }`. Confere chave do Apify e limite do dia (409 com mensagem, como as outras rotas). Enfileira. `202 { tarefas: number }`. Idempotente: não enfileira conta que já está em lote ativo. |
| `GET /gosto/classificacao/estimativa` | `Estimativa` (quantidade = itens elegíveis sem classificação e fora da fila) |
| `POST /gosto/classificacao` | Confere chave do Jev e limite do dia. Marca `classificando_em` e enfileira uma tarefa por item. `202 { tarefas: number }`. Idempotente. |
| `GET /gosto/analise` | Query `incluirSemDecisao` (padrão `true`). Base = itens das contas cuja classe efetiva NÃO é `relacao` nem `ignorar` (e sem decisão entram quando `incluirSemDecisao`). Resposta abaixo. |
| `DELETE /gosto` | Apaga arquivos, contas e itens do projeto. `{ ok: true }`. |

Resposta de `GET /gosto/analise`:

```ts
interface AnaliseGosto {
  base: { interacoes: number; contas: number; contasSemDecisao: number; periodoInicio: string | null; periodoFim: string | null }
  porTipo: Partial<Record<TipoInteracao, number>>
  porFormato: { reel: number; post: number; story: number; outro: number }
  porMes: { mes: string; curtidas: number; salvos: number }[]        // "2026-09"
  topContas: { usuario: string; nome: string | null; seguidores: number | null; pontos: number; contagens: Partial<Record<TipoInteracao, number>> }[] // até 10
  hashtags: { tag: string; n: number }[]                                // até 20
  natureza: { valor: string; n: number; salvos: number }[]
  dimensoes: Record<string, { valor: string; n: number }[]>             // chave = dimensão; até 6 valores, só itens classificados, sem `incerto`
  classificados: number
  elegiveis: number                                                      // itens da base com legenda
  aberturas: { usuario: string; tipo: TipoInteracao; texto: string; url: string }[] // até 12: primeira linha (até 140 caracteres) das legendas mais pesadas (salvo antes de curtida)
}
```

## Tela (módulo web `gosto`, rota `/gosto`, item de menu no grupo da Pesquisa com o ícone `Heart`)

Mesmos padrões do resto do app (cartões, tema claro e escuro, cor de destaque, `CustoCompacto` para todo custo, ícone com dica, uma ação principal por tela).

1. **Sem arquivo:** cartão de importação com o passo a passo ("Instagram, Central de Contas, Suas informações e permissões, Exportar suas informações, Exportar para o
   dispositivo, escolher só 'Suas atividades no Instagram', formato JSON, período inteiro"), área de soltar o .zip (clique ou arrastar), e a frase de privacidade (o arquivo não é
   guardado; só links, legendas e contas). Erros do servidor aparecem no próprio cartão.
2. **Com arquivo:** faixa fixa no topo: resumo ("995 interações de 453 contas, de 7 de outubro de 2025 a 6 de outubro de 2026"), botão principal conforme o próximo passo
   (primeiro "Ler seguidores", depois "Classificar o conteúdo"), cada um com o cifrão, andamento enquanto roda ("Lendo seguidores: 42 de 139", com polling), e um menu
   com "Subir outro arquivo" e "Apagar meus dados" (confirmação dentro da própria tela).
3. **Aba Contas:** filtros em chips com contagem (Todas, Interesse, Relação, Ignoradas, Sem decisão), ordenação (Seguidores, Pontos, Interações, Recentes; padrão seguidores,
   da maior para a menor), busca, botão "Aceitar sugestões (N)". Cada linha é uma conta: iniciais, nome e @ (link para o Instagram), seguidores ("2,3 mi", "12 mil", "?"),
   chips de contagem ("18 curtidas", "1 salvo", "79 stories", "3 comentários"), "Conteúdo pessoal 70%" quando há, a sugestão com os motivos em palavras
   ("poucos seguidores, curte os stories"), e o controle de decisão com três botões só de ícone e dica (Interesse, Relação, Ignorar). A decisão da pessoa fica marcada;
   a sugestão aparece como um contorno suave no botão sugerido.
4. **Aba Meu gosto:** texto de base ("Baseado em 612 interações de 301 contas. Fora: contas marcadas como Relação ou Ignorar. 87 contas sem decisão entram; marque para refinar", com o
   interruptor "Incluir contas sem decisão"). Blocos com barras em CSS (sem biblioteca de gráfico): Formatos; O que você salva e o que você curte (natureza); uma barra por dimensão
   (tema, abertura, mecanismo, estrutura, evidência, emoção, especificidade, chamada) quando há classificação, ou um convite para classificar quando não há; Hashtags;
   Contas que mais pesam; Mês a mês; Aberturas de exemplo ("referência, não copie"). Botão "Copiar resumo" (texto em Markdown).
5. Textos em pt, en e es no dicionário do módulo (`gosto.*`), sem travessão. As opções de `natureza` e das dimensões usam os rótulos que a Pesquisa já traduz quando existirem.

## Pronto quando

- Tipos (`tsc`), testes do servidor (unidade e integração com banco) e da tela verdes; testes novos para tudo o que este desenho descreve; o teste canário de isolamento do núcleo
  continua verde com as rotas novas; `i18n/tela.test.ts` e `i18n/completude.test.ts` verdes.
- `pnpm modulo verificar gosto` verde. Versão do módulo 1.0.0; `dependeVersoes: { pesquisa: "1.10.0" }`; `nucleoMinimo: "1.7.0"`.
- Testes com fixture sintética (zip montado no teste, com dados inventados e a acentuação quebrada de propósito). Nenhum teste usa o arquivo real do Tai nem chama Apify ou Jev de verdade.
- Importar o arquivo real do Tai (grátis) mostra 1.031 interações e 454 contas: 995 de curtidas, salvos, stories e vistos, mais 36 comentários. Um comentário
  não traz o dono e é ignorado (aparece em `ignorados`). Os números foram contados à parte, em Python, com o mesmo arquivo.

## Fora desta versão

Resumo escrito pelo modelo forte; ler o vídeo ou a imagem dos salvos (coleta por link + leitura por IA, cerca de US$ 1,1 os 107 salvos); alimentar o Lead ideal; importar mais de um arquivo por pessoa
com mesclagem de contas por pessoa.

## Acompanhar (versão 1.1.0, 7 de outubro de 2026)

Pedido do Tai depois de testar a 1.0.0: ligar as contas à Pessoas e negócios e a Redes sociais. O botão "Acompanhar" (por conta, ou "Acompanhar as N de Interesse") cria o acompanhado e o perfil do Instagram
na Pesquisa SEM coleta: a etiqueta favorita nasce em Pessoas e negócios (ou junta com a de mesmo nome) e a conta aparece em Redes sociais, onde Atualizar mostra o custo antes de coletar. A ligação é lida
da Pesquisa a cada leitura (sem coluna nova): `ContaGosto` ganha `acompanhadoId` e `etiquetaId`, e o resumo de `GET /gosto/estado` ganha `acompanhadas` e `interesseSemAcompanhar`. Rota nova:
`POST /gosto/contas/acompanhar` com `{ ids }` ou `{ classe: "interesse" }` (até 500 por chamada), resposta `{ criados, jaAcompanhados, restantes }`. Só o que a própria Pesquisa já faz ao nascer uma
etiqueta custa algo: uma consulta de centavos ao modelo de texto para dizer se é pessoa ou negócio.
