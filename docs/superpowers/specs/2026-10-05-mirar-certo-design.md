# Fase 2: Mirar certo (Concorrentes pela palavra no Google)

Data: 5 de outubro de 2026. Aprovada pelo Tai no plano de 4 de outubro de 2026 ("Pode seguir para a Fase 2"). Este documento só detalha o plano aprovado.

## Problema

Na busca real "curso de hof online", 0 das 12 páginas lidas tinham checkout e só 2 tinham WhatsApp: eram cursos gratuitos com certificado pago, portais e faculdades. Achar a página certa vem antes de ler a fundo. Os links de WhatsApp (`wa.me`, `api.whatsapp.com`) e de checkout (`pay.hotmart`, `pay.kiwify`, `checkout...`) só aparecem DEPOIS de abrir a página, então a mira certa é uma varredura barata, sem IA, antes da leitura funda.

## Decisões

1. **Varredura barata**: nova tarefa `varrer_paginas_google` abre todas as páginas relevantes (tipo diferente de `rede_social`, `fora_do_assunto` e `marketplace`; tipo em branco entra) pelo mesmo ator do Apify da leitura (`iniciarLeituraDePaginas`), guarda `texto`, `links` e os preços, e NÃO chama modelo nem Jev. Custo medido: US$ 0,0025 por página (a estimativa da tela usa `USD.leituraDePagina`, 0,003).
2. **Novos estados de leitura**: `varrendo` e `varrida`. Fluxo: `nao_lida` para `varrendo` para `varrida`; a leitura funda vai de `nao_lida` ou `varrida` para `na_fila`, `lendo` e `lida`. Página `varrida` já tem `texto`: a leitura funda NÃO abre a página de novo (só descreve e classifica, sem custo de coleta). Varredura nunca dispara a síntese.
3. **Por código, sem IA**: `extrairPrecos(texto)` acha preços em reais ("R$ 97", "R$ 1.497,00", "12x de R$ 9,70", "à vista"), e `temSinalDeCompra(texto)` detecta chamada de compra ("comprar", "garanta", "matricule-se", "inscreva-se", "quero", "adquirir", "assinar" perto de um botão ou link). Colunas novas: `paginas_google.precos jsonb`, `sinal_de_compra boolean`, `varrida_em timestamptz`.
4. **Menos ruído na busca**: opção "Tirar governo, faculdade e tribunal" que acrescenta `-site:gov.br -site:edu.br -site:jus.br` à consulta enviada ao Google (só para o país Brasil; o termo guardado e mostrado continua o digitado). Ligada por padrão no Brasil, com a explicação na tela. Coluna `buscas_google.tira_ruido boolean not null default false` (buscas antigas ficam sem).
5. **Tela**: na faixa de ação (`GooglePainel`) o botão "Varrer as páginas" com custo à vista e o andamento "Varrendo as páginas: 5 de 12"; na aba Páginas, chips de filtro (Todas, Com checkout, Com WhatsApp, Com preço) e selos nas linhas (plataforma do checkout, WhatsApp, menor preço); depois da varredura, botão "Marcar as com checkout" (usa a escolha de páginas que já existe); no formulário da busca, a opção da decisão 4.
6. **Sem gasto automático**: nada varre sozinho. O botão mostra o custo e só a pessoa dispara.

## API (Pesquisa)

- `POST /api/buscas-google` aceita `tiraRuido?: boolean` (padrão: verdadeiro quando o país é `br`, falso nos outros). `GET /api/buscas-google` e `GET /api/buscas-google/:id` devolvem `tiraRuido`.
- `GET /api/buscas-google/:id/estimativa-varredura` devolve o mesmo formato da `estimativa-leitura` (paginas, coletaUsd, totalUsd, hojeUsd, orcamentoUsdDia, chaves) para as páginas que seriam varridas; páginas já varridas ou lidas não entram.
- `POST /api/buscas-google/:id/varrer` com `{ paginaIds?: string[] }` (padrão: todas as relevantes ainda não varridas nem lidas) enfileira a varredura e devolve `{ paginas, tetoUsd }` com 202. Respeita o limite diário e a chave do Apify como a leitura já faz.
- Cada página da busca ganha `precos: { texto: string, valorCentavos: number | null, tipo: "preco" | "parcela" | "avista" }[]` (no máximo 8), `sinalDeCompra: boolean`, `varridaEm: string | null`; o status aceita `varrendo` e `varrida`. `links` (redes, whatsapp, checkout) já existe.
- A estimativa e a execução da leitura funda (`/estimativa-leitura`, `/ler`) passam a custar zero de coleta para páginas já varridas.

## Fora desta fase (de propósito)

Ligar a página à etiqueta pelo Instagram que ela cita (um link de terceiro poderia juntar pessoas diferentes sem volta); print da página e extração mais funda (Fase 3); filtros dos Anúncios (Fase 5).

## Testes

Unidade: `extrairPrecos` e `temSinalDeCompra` com textos reais de página de venda e de página que não vende; consulta com `-site:` só no Brasil. Integração com o Apify simulado: varredura grava texto, links e preços e não chama modelo; página varrida não reabre na leitura funda; falha de uma página não derruba as outras; varredura nunca dispara a síntese; estimativa ignora varridas e lidas; isolamento por projeto das rotas novas (o teste canário). Tela: lógica pura de filtro e selos.

## Atualizações depois da revisão (5 de outubro de 2026)

1. Página `falhou` SEM texto pode ser varrida de novo (custo à vista); com texto guardado nunca é reaberta (`temTexto` na API). A leitura funda também usa `texto is not null` para decidir o que já foi aberto.
2. A lista `GET /api/buscas-google` traz `varrendo` (contagem) para a lista se atualizar sozinha.
3. O andamento da varredura é "Varrendo N páginas", sem razão: o Apify roda tudo numa execução e o servidor grava no fim.
4. Preços e chamada de compra: regras mais conservadoras (ver `docs/DECISOES.md`, seção "Mirar certo"). Preço que está só em imagem não é achado por texto: Fase 3.
5. Ao ligar, o servidor preenche `precos` e `sinal_de_compra` das páginas antigas que já tinham texto.
