# Funil: o mapa do funil dos concorrentes de uma palavra

Data: 5 de outubro de 2026. Pedido do Tai em 5 de outubro de 2026 ("agora crie o funil"), módulo previsto no plano desde 3 de outubro de 2026 (upsell da venda em módulos: Pesquisa, Criação e Funil). Módulo novo `funil`, `depende: ["pesquisa"]`, versão 1.0.0, `nucleoMinimo` 1.6.0.

## O que é

A pessoa digita uma palavra (por exemplo "curso de hof online") e o Funil monta, sozinho e com o custo à vista, o **caminho que cada concorrente faz o cliente percorrer**: do anúncio à página, da página à chamada (checkout, WhatsApp, formulário, outra landing) e às redes sociais, com a prova (print, links, preço, anúncios no ar), mais uma comparação de padrões entre os concorrentes. Ele **empilha o que a Pesquisa já faz** (busca no Google, varredura e leitura das páginas, anúncios da Meta por site, síntese) numa ordem só, sem a pessoa clicar em cada etapa.

## O que o Funil NUNCA faz (regra de segurança)

- Nunca compra, nunca cadastra dados, nunca preenche formulário, nunca clica em botão de pagamento ou de checkout, e nunca abre página de checkout (Hotmart, Kiwify, Eduzz e parecidas): só REGISTRA o endereço e a plataforma que a página de venda mostra.
- Nunca gasta além do que a pessoa autorizou: o custo estimado total aparece antes do clique, cada etapa respeita o limite diário do app (`conferirOrcamento`) e o funil para e marca `falhou` se o gasto passar de 1,5 vezes a estimativa.
- Nunca segue links de página para página (isso é o "Mapear um site" da etapa seguinte do plano).
- Nenhuma etapa dispara sozinha depois de pronta: o funil roda uma vez por clique.

## Etapas (máquina de estados, uma tarefa `funil_avancar` idempotente por funil)

`criado` para `buscando` para `varrendo` para `lendo` (opcional) para `anuncios` (opcional) para `sintetizando` (opcional) para `pronto`; `falhou` e `cancelado` são finais.

1. **Buscando**: cria a busca no Google (a mesma da Pesquisa, `comAnuncios: true`, `tiraRuido` ligado no Brasil) e espera a busca e a classificação dos resultados terminarem.
2. **Escolhendo os concorrentes** (por código, sem custo): um domínio por concorrente, no máximo N (1 a 8, padrão 5), ranqueados por tipo (`venda_direta` e `captura` valem mais; `rede_social`, `marketplace` e `fora_do_assunto` nunca entram; domínio de governo nem aparece porque a busca já tira), depois pela posição no Google, e a página escolhida de cada domínio é a mais bem colocada entre as dele.
3. **Varrendo**: varredura barata (US$ 0,008 por página, a mesma da Pesquisa) das páginas escolhidas: texto, links (checkout, WhatsApp, redes) e print.
4. **Lendo** (opção, padrão ligada): leitura funda com o print (US$ 0,005 por página): promessa, oferta, preço, seções e chamadas.
5. **Anúncios** (opção, padrão ligada): um pedido de anúncios por site da Meta para cada concorrente (`tipo: site`, até 30 por concorrente, padrão 15), **sem a leitura por IA de cada anúncio** (o funil só precisa de quantidade, tempo no ar, formato e destino; a leitura de cada um custaria de US$ 0,0055 a 0,011 por anúncio). Coluna nova `pedidos.sem_leitura boolean default false` na Pesquisa.
6. **Sintetizando** (opção, padrão ligada): uma chamada ao modelo forte (US$ 0,06) compara os funis: padrões de caminho, o que se repete, o que quase ninguém faz (hipótese, não prova), com cada achado citando os concorrentes que o sustentam (citação conferida em código, como a síntese e o modelo da Pesquisa).

Cada espera usa `ErroTemporario` com `esperaSeg` e `contaTentativa = false` (a tarefa volta sozinha, sem gastar tentativa). Falha de uma etapa marca `falhou` com o motivo e a pessoa pode **Continuar** (volta à etapa que falhou) ou **Cancelar**. A leitura e os pedidos já pagos nunca são pagos de novo ao continuar.

## Refatoração na Pesquisa (necessária e testada pela suíte existente)

As ações das rotas viram funções reutilizáveis, e as rotas passam a chamá-las (sem mudar o comportamento nem as respostas): `criarBuscaGoogle`, `iniciarVarredura(buscaId, paginaIds)`, `iniciarLeitura(buscaId, paginaIds)` e `criarPedidoDeAnuncios(opcoes)`, cada uma devolvendo um resultado tipado (sucesso ou erro com o código e a mensagem que a rota devolve hoje). O Funil as chama dentro do projeto da tarefa. A Pesquisa não importa o Funil.

## Dados do módulo (migração `0001_funil.sql`)

- `funis`: `id`, `espaco_id`, `termo`, `pais`, `opcoes jsonb` (concorrentes, anuncios, anunciosPorConcorrente, lerPaginas, sintese), `estado`, `etapa`, `erro`, `busca_id` (da Pesquisa, sem chave estrangeira porque o módulo pode ser instalado depois, como a marca da Criação), `estimativa_usd`, `sintese jsonb`, `sintese_status`, `criado_em`, `atualizado_em`, `concluido_em`.
- `funil_concorrentes`: `id`, `funil_id` (cascata), `dominio`, `posicao`, `pagina_id` (da Pesquisa, sem chave), `pedido_id` (idem), `ordem`.
- O MAPA de cada concorrente é montado na leitura (nada duplicado): página (`paginas_google`), anúncios (`pedidos`/`publicacoes` do pedido) e destinos (os `links` da página).

## API (módulo Funil)

- `GET /api/funis` lista (`id, termo, pais, estado, etapa, concorrentes, estimativaUsd, gastoUsd, criadoEm, erro`). `gastoUsd` = soma dos custos do projeto desde que o funil começou (com a ressalva, na tela, de que inclui qualquer outro gasto do app nesse período).
- `GET /api/funis/estimativa?termo&pais&concorrentes&anuncios&anunciosPorConcorrente&lerPaginas&sintese` devolve `{ etapas: [{ id, rotulo, usd, detalhe }], totalUsd, hojeUsd, orcamentoUsdDia, chaves: { apify, openrouter, jev }, avisos: string[] }`.
- `POST /api/funis` com `{ termo, pais, concorrentes, anuncios, anunciosPorConcorrente, lerPaginas, sintese }` (202 `{ id }`; 400 corpo inválido; 409 sem chave do Apify, sem chave do OpenRouter quando há leitura ou síntese, ou limite do dia) cria o funil e enfileira o primeiro passo.
- `GET /api/funis/:id` devolve `{ funil, etapas, concorrentes, sintese }`: `etapas` é a lista `{ id, rotulo, estado: pendente | andando | pronta | pulada | falhou, detalhe }`; cada item de `concorrentes` traz `dominio`, `posicao`, a `pagina` (id, url, título, tipo, leitura resumida com promessa, oferta e preço, seções, chamadas, `precos`, `sinalDeCompra`, `temCaptura`, `capturaUrl`), os `destinos` (`checkout [{ plataforma, url }]`, `whatsapp []`, `redes [{ rede, url }]`), os `anuncios` (`pedidoId`, `status`, `total`, `ativos`, `diasDoMaisAntigo`, `formatos { video, imagem, carrossel }`, `destinoMaisComum`) e o `caminho` (a ordem dos degraus por código: `anuncio`, `pagina`, `checkout`, `whatsapp`, `formulario`, `redes`); `sintese` traz `padroes`, `diferenciais` (no formato de achado da síntese: `titulo`, `descricao`, `paginas` = números dos concorrentes, `confianca`), `concorrentes [{ indice, dominio }]`, `ressalvas`, `modelo`, `geradaEm`.
- `POST /api/funis/:id/continuar`, `POST /api/funis/:id/cancelar`, `DELETE /api/funis/:id` (apagar só tira o funil; os dados da Pesquisa ficam).

## Tela (módulo Funil)

Item de menu "Funil" no grupo Pesquisar. `/funil` (histórico e botão "Novo funil"), `/funil/novo` (palavra, país, quantos concorrentes, as três opções com o custo de cada etapa e o total, "Mapear o funil" com a frase de autorização do gasto; avisos de chave faltando e de limite do dia) e `/funil/:id` (andamento por etapa com o que já foi feito, a síntese no topo, e uma coluna por concorrente com os degraus Anúncios, Página, Chamada, Redes, o print como miniatura, os links com a plataforma, o preço quando houver, "Copiar mapa do funil" que copia um texto por código, e links para a busca e para os pedidos de anúncios como prova). Textos em pt, en e es; botão só de ícone com `title`.

## Fora desta versão (de propósito)

Ler a página de checkout, seguir o salto da página de catálogo até a landing de venda (`Mapear um site`), analisar perfis orgânicos dos concorrentes, anúncios do Google (Transparência) e funil a partir de um site em vez de palavra.

## Estimativa de custo (cinco concorrentes, tudo ligado, medida em preços de 5 de outubro de 2026)

Busca no Google US$ 0,034 + varredura 5 x 0,008 = 0,040 + leitura 5 x 0,005 = 0,025 + anúncios 5 x (15 x 2 x 0,0058 = 0,174) = 0,87 + síntese 0,06 = **cerca de US$ 1,03**. Sem anúncios: cerca de US$ 0,16. Os anúncios dominam o custo e ficam como opção.

## Testes

Servidor: a escolha dos concorrentes (por código, com casos reais), a máquina de estados (cada transição, espera sem gastar tentativa, retomada depois de queda sem pagar de novo, falha e continuar, cancelar, teto de 1,5 vezes a estimativa), as rotas (corpo inválido, chaves, limite do dia, isolamento por projeto pelo teste canário), a montagem do mapa (`caminho`, destinos, anúncios), a síntese (citações conferidas, resposta torta) e a refatoração da Pesquisa (a suíte existente continua passando). Tela: lógica pura (estimativa por etapa, andamento, texto do mapa copiado, caminho). Teste de instalação dos zips com o módulo Funil.

## Atualizações depois da revisão independente (5 de outubro de 2026)

Uma revisão (opus) do dinheiro e da máquina de estados achou defeitos reais, todos corrigidos antes de o módulo ir ao ar:

1. **Teto de gasto**: confere só antes de um passo pago (nunca na espera nem na passagem gratuita para `pronto`: trabalho já pago e entregue nunca falha por teto), vale o MAIOR entre 1,5 vezes a estimativa e a estimativa mais US$ 0,30, o Jev da busca entra na estimativa, e **só um funil por vez por projeto** (o gasto é medido pela janela de tempo do projeto, então dois funis juntos se contaminariam). O `Continuar` mede a janela até a falha e desconta o que o app gastou fora do funil entre a falha e o clique (`gasto_fora_usd`).
2. **Checkout nunca é concorrente**: a escolha recusa qualquer host que a lista de checkouts do app reconhece (a lista de plataformas das etiquetas ganhou Greenn, Kiwify.app, Ticto.app, Yampi, Hubla, Stripe, Pagar.me e Mercado Pago), e uma trava independente antes de enviar qualquer URL ao Apify recusa host de checkout. Antes, a lista menor deixava um checkout virar "concorrente" e o Apify o abria, contra a regra de nunca abrir página de pagamento.
3. **Continuar não paga de novo o que já começou**: quando a tarefa parada tem `runId` (a execução do Apify já foi iniciada e paga), o `Continuar` revive essa mesma tarefa em vez de criar uma nova. Só recria quando a execução nunca chegou ao Apify.
4. **O pedido de anúncios usa o domínio registrável** (`lp.cursohof.com.br` vira `cursohof.com.br`), senão os anúncios que levam ao domínio principal ficavam de fora.
5. **Tarefa zumbi** (o servidor caiu no meio): o `Continuar` vale também para funil andando sem tarefa viva, e o núcleo recupera tarefas travadas a cada 5 minutos (limite de 20 minutos), não só ao subir.
6. **Padrão de anúncios por concorrente: 10** (estimativa de cerca de US$ 0,74 com cinco concorrentes e tudo ligado), para caber no limite diário padrão de US$ 1 de uma instalação nova.
7. **Cancelar** também cancela as tarefas da Pesquisa que ainda não começaram (sem `runId`) e marca como falhado o pedido de anúncios que ainda não foi ao Apify.
8. **Diferenciais** (o que quase ninguém faz) podem vir sem concorrente citado: são hipótese, como o gap da síntese da Pesquisa. **Padrões** continuam exigindo a citação dos concorrentes.
9. **Versão mínima de módulo**: o manifesto ganha `dependeVersoes` (por exemplo `{ "pesquisa": "1.10.0" }`), conferido ao ligar o servidor, ao instalar e em `verificar`; o Funil exige a Pesquisa 1.10.0 e a Criação a Pesquisa 1.9.0.
