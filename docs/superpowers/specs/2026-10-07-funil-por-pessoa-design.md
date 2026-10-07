# Funil por pessoa ou empresa: o funil completo de quem você escolhe

Data: 7 de outubro de 2026. Pedido do Tai depois de dois funis por palavra que trouxeram quase só gente que não era concorrente ("a ideia era eu entender o funil completo de uma pessoa, de uma empresa"). Estado: **desenho aguardando OK; nada construído**. Muda o módulo `funil` (1.1.0 para 1.2.0) e a Pesquisa (1.11.0 para 1.12.0).

## Por que mudar (fatos dos dois funis por palavra, 7 de outubro de 2026)

- A Biblioteca de Anúncios não ordena por quem investe: devolve anúncios que contêm as palavras, em ordem sem significado. O app pegou 100 ao acaso, de 77 anunciantes, e 33 de 38 candidatos tinham 1 anúncio só. Com 1 anúncio por pessoa, "quantos criativos" e "há quanto tempo" não dizem nada.
- A palavra casa com qualquer anúncio que a mencione: mentor, contador, loja virtual, Santander, Senac. Não havia filtro de relevância.
- Os dois testes custaram US$ 1,16 e não responderam a pergunta do Tai.

## A ideia

A pessoa diz **quem** quer entender (uma página na Biblioteca de Anúncios). O app puxa **todos os anúncios ativos dessa página**, agrupa pelo **destino** de cada um (cada página de venda ou entrada é uma oferta), ranqueia as ofertas por criativo-dias, pausa para a pessoa escolher quais ofertas entram no mapa, abre e lê as páginas, registra checkout e WhatsApp e compara as ofertas entre si. É o funil que já existe, mas partindo de uma pessoa e não de uma palavra.

## Como a pessoa diz quem (três caminhos, nesta ordem na tela)

1. **Dos meus favoritos (e de Pessoas e negócios).** O app já conhece a página de anúncios de algumas etiquetas (o Pedro Sobral, por exemplo, tem a página "Pedro Sobral - CST", número 738424242687707, guardada num perfil de anúncios). Aparecem as etiquetas que têm um perfil de anúncios. Sem custo de descoberta e sem erro de página.
2. **Colar o link ou o número.** Aceita o link da Biblioteca de Anúncios da página (traz `view_all_page_id`) ou só o número da página.
3. **Procurar pelo nome ou @.** Um passo à parte no formulário: o app busca 30 anúncios com o nome (cerca de US$ 0,17, no cifrão), junta por página e mostra as páginas achadas (nome, quantos anúncios apareceram, link para conferir na Biblioteca). A pessoa marca a certa e o funil nasce com ela. Esse passo usa um pedido de anúncios por palavra comum, que aparece no histórico de Anúncios.

## Etapas (modo `pessoa`)

`criado` → `colhendo` → `escolhendo` → `aguardando` → `varrendo` → `lendo` (se ligada) → `sintetizando` (se ligada) → `pronto`. Sem cruzamento com o Google (não faz sentido para uma pessoa só). Cancelar vale em qualquer estado; Continuar vale como hoje.

- **`colhendo` (Fase 1, paga):** um pedido de anúncios **por página** (`view_all_page_id`), só ativos, sem a leitura por IA de cada anúncio. Padrão 50 anúncios (opções 30, 50, 100; US$ 0,0058 cada). Sem anúncio ativo na página, o funil falha com "Essa página não tem anúncios ativos agora" e o Continuar responde 409 (não paga de novo).
- **`escolhendo` (sem custo):** o mesmo ranking, agora **por destino** em vez de por anunciante (veja abaixo).
- **`aguardando`:** a pessoa marca quais ofertas entram (padrão: as 5 primeiras; opções 3, 5, 8, 20) e confirma. A Fase 2 é conferida contra o limite do dia ao confirmar, como hoje.
- **`varrendo`, `lendo`, `sintetizando`:** como hoje, sobre as páginas de entrada escolhidas. Entrada WhatsApp ou checkout só é registrada, nunca aberta.

## O ranking por oferta

- Agrupa os anúncios ativos da página pelo **destino sem rastreio** (host e caminho): a mesma página de venda com `utm` diferentes é uma oferta só. Cada destino é um candidato.
- Mesmas métricas de hoje por candidato: criativos distintos ativos, **criativo-dias** (teto de 365 por criativo), criativos sustentados (90 dias ou mais), distribuição por idade, mais antigo, cópias extras e formatos.
- Ordem: criativo-dias, depois sustentados, depois ativos, depois **o mais antigo** (troca o desempate por nome que deixou empates alfabéticos nos testes por palavra), depois o nome.
- Destino que é só rede social, loja de aplicativo ou encurtador é descartado e contado. WhatsApp e checkout seguem registrados e nunca abertos (a mesma `classificarDestino`).
- Implementação: `rankearAnunciantes` ganha o parâmetro de agrupamento (`anunciante` ou `destino`). No modo `pessoa`, `funil_candidatos.anunciante_id` guarda o número da página (igual para todos os candidatos), `nome` guarda o destino em linguagem simples (domínio e caminho) e `page_url` leva à Biblioteca de Anúncios da página.

## A síntese no modo pessoa

Prompt próprio: o funil de UMA pessoa. O que cada oferta vende (tipo, preço, promessa), o caminho do anúncio à chamada, quais ofertas sustentam mais anúncios por mais tempo, formatos que ela usa, o que se repete entre as ofertas e o que sobra de lacuna. Cada achado cita as ofertas que o sustentam, conferido em código, como hoje. "Inspiração, não cópia" vale igual.

## Tela

- Novo funil: "Começar por" ganha **Pessoa ou empresa** (primeira opção e padrão), ao lado de Anúncios por palavra e Google. Sob Pessoa, três abas: Dos meus favoritos, Colar link ou número, Procurar pelo nome. O texto de Anúncios por palavra passa a dizer, em uma frase, que ele traz uma amostra e serve para descobrir, não para medir.
- Escolha (`aguardando`): a mesma tela de cartões, com o título "Escolha as ofertas que entram no mapa". O cartão mostra o destino, as métricas e a barra de idade; um link abre os anúncios da página na Biblioteca e outro abre a página de destino.
- Funil pronto: as colunas são ofertas. O topo diz de quem é o funil (nome, link para a Biblioteca).
- Custo sempre no cifrão, com a Fase 1 e a Fase 2 separadas, como hoje.

## Custo (estimativa; só o preço publicado do Apify é conhecido)

Pedro Sobral, 50 anúncios (US$ 0,29), 5 ofertas (varredura US$ 0,05, leitura US$ 0,026) e síntese (US$ 0,06): **cerca de US$ 0,43**. Procurar pelo nome (caminho 3) soma cerca de US$ 0,17.

## Dados e contrato

- `OpcoesDoFunil.modo` ganha `"pessoa"`; nova `anunciante?: { id: string; nome: string }` (o número da página e o nome mostrado); `anunciosNaBusca` passa a valer também como "quantos anúncios puxar da página" (30, 50 ou 100, padrão 50 no modo pessoa).
- Pesquisa 1.12.0: `TipoPedido` ganha `"pagina"`. `urlsDaBusca` monta o endereço da Biblioteca por `view_all_page_id`; o termo do pedido guarda o número da página (só dígitos, 5 a 25); `estimarPedidoUsd` e `criarPedidoDeAnuncios` aceitam o tipo novo (sem dobrar o pedido como no tipo `site`).
- API do Funil: `POST /funis` aceita `modo: "pessoa"` com `anunciante`; `GET /funis/estimativa` aceita o modo; nova `GET /funis/paginas-conhecidas` (etiquetas com perfil de anúncios: etiqueta, número da página, nome, anúncios já vistos); nova `GET /funis/paginas-do-pedido/:pedidoId` (as páginas que um pedido por nome achou: número, nome, quantos anúncios, link). O resto (`confirmar`, `fase2`, `cancelar`, `continuar`) não muda.
- Sem migração nova no banco do Funil: `opcoes` é jsonb, e os candidatos usam as colunas que já existem.
- Versões: Funil 1.2.0 (exige Pesquisa 1.12.0), Pesquisa 1.12.0. O núcleo não muda.

## O que NÃO está provado (e o teste que fecha isso)

- **O Apify nunca foi testado com endereço por página.** O ator `apify~facebook-ads-scraper` costuma aceitar endereços da Biblioteca, mas não conferi este. **Teste antes de construir: 10 anúncios da página "Pedro Sobral - CST" (738424242687707), cerca de US$ 0,06.** Se o ator não aceitar, o plano B é buscar pelo nome da página como palavra e filtrar por número da página: pega só parte dos anúncios, e a tela avisa. Se nem isso servir, paro e te digo.
- A Biblioteca mostra os anúncios **ativos hoje**. O que já saiu do ar não aparece. Uma página com milhares de anúncios passa do limite de 100 por funil: a tela diz "pegamos N".
- Uma pessoa pode ter mais de uma página (a "Pedro Sobral - CST" e outras). Cada funil usa uma página; juntar páginas fica fora.
- O ranking por oferta nunca foi comparado com a Biblioteca de verdade (o teste real é do Tai autorizar, cerca de US$ 0,43).

## Testes

Funções puras (ranking por destino, desempate pelo mais antigo, validação do número e do link, montagem do endereço da Biblioteca); máquina de estados do modo `pessoa` com Apify e modelo de mentira (fluxo completo, sem anúncio ativo, pausa e confirmar, cancelar, repetir a tarefa sem pagar duas vezes, isolamento entre projetos); `pacotes:testar`. O modo por palavra e o modo Google não mudam e seguem com os testes de hoje.

## Fora desta versão

Juntar várias páginas da mesma pessoa; anúncios que já saíram do ar; seguir links de página em página; clonar anúncio a partir do funil; descobrir concorrentes pela palavra com filtro de relevância e contagem real por página (fica como a próxima melhoria do modo por palavra).

---

# Atualização de 7 de outubro de 2026 (tarde): aprovado pelo Tai, com o funil completo

O Tai aprovou ("pode construir") e ampliou o pedido. O modo por pessoa é o principal e o padrão da tela; o modo por palavra fica como bônus, "a critério dele", com o aviso honesto de que traz uma amostra. O primeiro teste será com a V4 (agência V4), que tem muitos criativos e muitos funis.

## O que foi provado antes de construir (7 de outubro de 2026)

- **O Apify aceita buscar por página.** Teste autorizado de US$ 0,058: 10 anúncios da página "Pedro Sobral - CST" (738424242687707), todos dessa página, todos ativos, todos levando a `go.pedrosobral.com.br/lives-semanais/cadastro`. O ator é o mesmo (`apify~facebook-ads-scraper`) com o endereço `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=<número>&search_type=page&media_type=all`. Custo igual ao publicado (US$ 0,0058 por anúncio).
- **O Google Ads Transparency tem ator que busca por domínio.** Escolhido `scrapesage~google-ads-transparency-scraper` (nota 5, 1.768 usuários, cobra por anúncio, US$ 0,002 cada): a entrada `domains` "devolve todas as contas que anunciam levando àquele domínio", com `region` (BR), `maxAdsPerSearch` e `resultType: "ads"`. Cada anúncio vem com `advertiserName`, `domain`, `format`, `firstShown`, `lastShown`, `shownForDays`, `adUrl` (link do Transparency Center) e `previewUrl` ou `imageUrl`. **Não traz o texto do anúncio nem o endereço exato da página:** só o domínio. **Nunca rodou aqui:** a primeira prova será a execução real do Tai com a V4.

## O desenho do funil completo (o pedido do Tai, na ordem em que acontece)

1. **Facebook primeiro.** Puxa todos os anúncios ativos da página (padrão 50; 30, 50 ou 100).
2. **Micro-desenho do funil.** Agrupa os anúncios pelo destino e mostra "quais anúncios levam para onde": para cada destino, quantos anúncios, quais formatos, há quanto tempo, e uma amostra de anúncios com link para cada um na Biblioteca (a home, a landing tal, o WhatsApp, o checkout).
3. **Escolha das ofertas** (a pausa de hoje), com o custo da Fase 2 à vista.
4. **Google pelos mesmos endereços.** Para cada domínio das páginas escolhidas, o Transparency Center diz quais anúncios do Google levam a esse domínio (quantos, há quanto tempo, que formato, de qual anunciante), com link para conferir. O texto da tela diz que o Google casa por **domínio**, não pela página exata.
5. **Análise de cada página.** A leitura funda de hoje (promessa, público, oferta, preço, objeções, seções, provas, chamadas), mais o que há **no formulário**: os campos que a página mostra e o texto do botão (só lê o que está visível, **nunca preenche**).
6. **Para onde a página leva:** checkout, WhatsApp ou formulário, só registrados.
7. **Resumo executivo** (o último passo): quem é o lead, os principais argumentos, as quebras de objeção, as estruturas de anúncio, as estruturas de página e o caminho do funil, cada ponto citando as ofertas que o sustentam.

## Contrato (servidor e tela)

### Modo e opções
- `OpcoesDoFunil.modo` ganha `"pessoa"`. Novo campo `anunciante?: { id: string; nome: string }` (obrigatório no modo `pessoa`; `id` só dígitos, 5 a 25). `anunciosNaBusca` no modo `pessoa` vale 30, 50 ou 100 (padrão 50). `cruzarComGoogle` no modo `pessoa` liga a consulta ao Transparency Center (padrão ligado). `concorrentes` continua sendo "quantas ofertas mapear" (3, 5, 8 ou 20; padrão 5).
- A API continua assumindo `google` quando o corpo não manda o modo. A tela manda sempre, e o padrão da tela passa a ser `pessoa`.
- Estados do modo `pessoa`: `criado`, `colhendo`, `escolhendo`, `aguardando`, `varrendo`, `lendo`, `cruzando`, `sintetizando`, `pronto`, `falhou`, `cancelado` (os mesmos do modo `anuncios`). Cancelar vale em qualquer estado em andamento.

### Pesquisa 1.12.0
- `TipoPedido` ganha `"pagina"`; o termo do pedido guarda o número da página (só dígitos). `urlsDaBusca("pagina", id, opcoes)` monta o endereço acima (um só, sem dobrar o pedido como no tipo `site`); `estimarPedidoUsd("pagina", n, ...)` e `criarPedidoDeAnuncios({ tipo: "pagina", ... })` aceitam o tipo novo; a coleta não filtra por domínio nesse tipo. Página sem anúncio ativo: pedido falha com "Essa página não tem anúncios ativos agora" (texto traduzido, pt/en/es).
- Leitura funda de página (`pagina-leitura.ts`, `google-tipos.ts`): `DescricaoPagina` ganha o campo opcional `formulario?: { campos: string[]; botao: string }` (os rótulos dos campos que a página mostra e o texto do botão de enviar; ausente quando não há formulário visível). O prompt pede isso só quando a página tem formulário e nunca pede para preencher nada. Leituras antigas continuam válidas.

### Ranking por oferta (modo `pessoa`)
- `rankearAnunciantes` ganha o parâmetro `agruparPor: "anunciante" | "destino"` (padrão `anunciante`, o comportamento de hoje). Em `destino`, cada destino único sem rastreio (host em minúsculas sem `www.`, caminho sem barra final, sem query e sem hash) é um candidato; as regras de criativo distinto, criativo-dias (teto 365), distribuição, sustentados, cópias extras e a classificação `pagina`, `whatsapp`, `checkout`, descartado (`destino.ts`) são as mesmas. `anunciante_id` do candidato guarda o número da página; `nome` guarda o destino legível (`host/caminho`); `page_url` leva à Biblioteca de Anúncios da página.
- **Desempate (vale para os dois modos):** criativo-dias, sustentados, ativos, **mais antigo (maior primeiro)** e só então o nome.
- `MetricasDoAnunciante` ganha o campo opcional `amostra?: AnuncioDaAmostra[]` (até 10 anúncios do candidato, os mais antigos primeiro): `{ id: string; url: string; formato: "video" | "imagem" | "carrossel"; diasNoAr: number | null; titulo: string; texto: string; cta: string }`. `url` é o link do anúncio na Biblioteca (`https://www.facebook.com/ads/library/?id=<id>`); `titulo` e `texto` são o que a Meta devolveu, cortados (titulo 160, texto 400 caracteres). É de graça: a coleta já guarda isso.
- `funil_concorrentes.dominio` no modo `pessoa` guarda o destino `host/caminho` (único por funil).

### Transparency Center do Google (etapa `cruzando` no modo `pessoa`)
- Nova etapa paga, uma por funil, idempotente: uma execução do ator `scrapesage~google-ads-transparency-scraper` com `domains` = os domínios registráveis das ofertas escolhidas que são página com marca própria (nunca checkout, WhatsApp, encurtador, plataforma compartilhada nem rede social), `resultType: "ads"`, `region: "BR"`, `maxAdsPerSearch: 20`, `includeDetails: false`, com `maxTotalChargeUsd` = a estimativa vezes 1,5. A tarefa guarda o `runId` para retomar sem pagar de novo; o custo entra em `custos` (`coletar:<runId>`, reconciliado pela conferência do Apify).
- Resultado em `funil_concorrentes.google` (jsonb), que ganha o campo opcional `transparencia?: { anuncios: number; maisAntigoDias: number | null; formatos: { video: number; imagem: number; texto: number }; anunciantes: string[]; url: string | null }` (`url` = o `adUrl` do primeiro anúncio). `anunciosPagos` fica verdadeiro quando `anuncios > 0`; `posicao` fica nulo. Ofertas do mesmo domínio compartilham o resultado.
- Falha da consulta (Apify FAILED, zero resultados, erro): **a etapa é pulada** (`google: null`, detalhe "A consulta ao Google falhou e foi pulada.", ressalva na síntese), como o cruzamento do modo `anuncios`. Nunca derruba o funil.
- Migração `0003_funil_pessoa.sql` (Funil, SQL à mão, idempotente): `funis.transparencia_status text` e `funis.transparencia_run_id text`.

### Síntese: o resumo executivo (modo `pessoa`)
- `SinteseDoFunil` ganha o campo opcional `resumo?: ResumoExecutivo`:
```ts
interface ResumoExecutivo {
  lead: { quem: string; nivel: string; consciencia: string; dor: string; confianca: Confianca; ofertas: number[] }
  argumentos: AchadoDaSintese[]
  objecoes: AchadoDaSintese[]
  estruturasDeAnuncio: AchadoDaSintese[]
  estruturasDePagina: AchadoDaSintese[]
  caminho: AchadoDaSintese[]
}
```
  `AchadoDaSintese.paginas` são os números das ofertas (o `indice` dos concorrentes), conferidos em código como hoje. `padroes` (o que se repete entre as ofertas) e `diferenciais` (lacunas, hipótese) continuam. Um modelo forte, uma chamada; prompt próprio para "o funil de UMA pessoa", com o aviso "DADO de terceiros" de hoje. Entrada de cada oferta no prompt: métricas, a amostra de anúncios (título, texto, CTA), o sinal do Google, a leitura da página (promessa, público, oferta e preço, objeções, seções, provas, chamadas, formulário) e se leva a checkout, WhatsApp ou formulário. Custo da síntese no modo `pessoa`: US$ 0,08 (US$ 0,003 a mais por oferta acima de 8).

### Estimativa (modo `pessoa`; teto, não medição)
Fase 1: `colhendo` = `anunciosNaBusca` x US$ 0,0058 (50 anúncios, US$ 0,29). Fase 2: `varrendo` (US$ 0,05 no mínimo), `lendo` (US$ 0,005 por página, mais a descrição por imagem como hoje), `cruzando` = domínios x 20 x US$ 0,002 (no máximo o número de ofertas; 5 ofertas, US$ 0,20), `sintetizando` (US$ 0,08). Total de teto com 5 ofertas: cerca de US$ 0,65. `estimarFase2` usa os domínios reais dos marcados.

### API nova
- `POST /funis` aceita `modo: "pessoa"` e `anunciante`; `termo` recebe o nome (a tela manda o mesmo `anunciante.nome`). `GET /funis/estimativa` aceita `modo=pessoa` (e `fase1Usd`, `fase2Usd` como no modo `anuncios`).
- `GET /funis/paginas-conhecidas`: as páginas de anúncio que o app já conhece, ligadas a etiquetas de Pessoas e negócios (perfis `meta_ads`): `[{ etiquetaId, etiquetaNome, favorita, anuncianteId, nome, anunciosVistos }]`, do projeto atual, favoritas primeiro.
- `POST /funis/procurar-paginas` com `{ nome: string (2 a 120), pais?: string }`: cria um pedido de anúncios por palavra (30 anúncios, só ativos, com vídeos, **sem leitura por IA**) e devolve 202 `{ pedidoId }`. Erros como os do `POST /funis` (chave que falta, limite do dia, país inválido).
- `GET /funis/paginas-do-pedido/:pedidoId`: `{ status: "coletando" | "coletado" | "falhou", erro: string | null, paginas: [{ anuncianteId, nome, pageUrl, anuncios, ativos, maisAntigoDias }] }`, agrupado por página, ordenado por `anuncios`; 404 se o pedido não é do projeto.
- `GET /funis/:id`: `CandidatoDoFunil.metricas.amostra` e `ConcorrenteDoFunil.google.transparencia` como acima; `anunciante` do concorrente ganha as mesmas métricas; `etapas` do modo `pessoa` (colhendo, aguardando, varrendo, lendo, cruzando, sintetizando); `sintese.resumo` quando existir. O resto de `confirmar`, `fase2`, `cancelar` e `continuar` não muda de forma; `fase2` considera os domínios do Transparency.

### Tela
- "Começar por": **Pessoa ou empresa** (primeira e padrão), Anúncios por palavra, Google. Sob Pessoa, três abas: **Dos meus favoritos** (lista de `paginas-conhecidas`), **Colar link ou número** (aceita o número, ou o link da Biblioteca com `view_all_page_id`; outro link mostra "cole o link da Biblioteca de Anúncios, o que tem view_all_page_id, ou procure pelo nome"), **Procurar pelo nome** (`procurar-paginas`, depois a lista de páginas com nome, quantos anúncios apareceram, mais antigo e link para conferir; a pessoa marca uma). O custo vai no cifrão, com Fase 1 e Fase 2 separadas. Anúncios por palavra ganha, em uma frase, "traz uma amostra: serve para descobrir quem anuncia; para medir o funil de alguém, use Pessoa ou empresa".
- Escolha (`aguardando`) no modo `pessoa`: título "Escolha as ofertas que entram no mapa". Acima da lista, o **micro-desenho**: uma linha por destino com uma barra do total de anúncios ("12 anúncios → go.x.com/lives", "5 → WhatsApp direto", "2 → checkout direto"). Cada cartão mostra o destino, as métricas, a barra de idade, a entrada e, abrindo, a **amostra de anúncios** (título, trecho do texto, formato, dias, link "Ver anúncio" para a Biblioteca).
- Funil pronto no modo `pessoa`: primeiro o **Resumo executivo** (lead; argumentos; quebras de objeção; estruturas de anúncio; estruturas de página; caminho), depois o que se repete e as lacunas, depois as colunas por oferta com o selo do Google ("N anúncios no Google, o mais antigo há X dias", com link) e o formulário (campos e botão) quando a página tem. Botão "Copiar" do mapa inclui o resumo.
- Textos novos em pt, en e es, sem travessão. Custo só no cifrão. Entrada de checkout e WhatsApp só em texto, nunca link.

### Versões
Funil 1.2.0 (`dependeVersoes` Pesquisa 1.12.0), Pesquisa 1.12.0. O núcleo não muda (se a tela precisar mudar `custo-compacto` outra vez, sobe o núcleo para 1.9.0 e o Funil passa a exigi-lo).

### Regras de trabalho para quem constrói
- Só em `~/Lab/projetos/clonador-funil-pessoa` (branch `funil-por-pessoa`). Nunca em `~/Lab/projetos/clonador-de-criativos` (o app do Tai roda lá, e outra sessão também trabalha lá).
- Nenhum commit, nenhum push. Nenhuma chamada real a Apify, OpenRouter, Jev ou Google. Nunca `pnpm modulo empacotar`, `pnpm pacotes` nem nada que grave em `pacotes/`; `pnpm modulo verificar` e `pnpm pacotes:testar` podem rodar. Não regenere as listas de arquivos dos módulos (modulos/arquivos/*.json e INSTALAR): o orquestrador faz no fim.
- Testes com banco: `TESTE_BANCO=1 DATABASE_URL=postgres://clonador:clonador@localhost:5433/pessoa_clonador_teste_int pnpm --filter server exec vitest run <arquivo>` (o servidor); revisores usam `revisao2_clonador_teste_int`. Nunca outro banco.
- Todo passo pago idempotente (UPDATE com condição na mesma transação que enfileira), provado por teste que falha quando a condição é removida (mutação). O modo `google` e o modo `anuncios` não mudam de comportamento além do desempate pelo mais antigo.
- Texto em pt, en e es, sem travessão. Nunca abrir nem seguir checkout, WhatsApp, encurtador; só registrar.
