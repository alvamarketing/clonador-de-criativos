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
