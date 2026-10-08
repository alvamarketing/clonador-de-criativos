# Decisões

Registro das decisões tomadas até 2 de outubro de 2026.

## Produto

- O Clonador nasce como app isolado, do zero, com código aberto.
- Quem instala usa as próprias chaves de análise (Apify, Jev, OpenRouter). O OpenRouter também gera as imagens; o izi é opcional.
- A Alva oferece também uma versão hospedada: a Alva paga as chaves e cobra créditos.
- O app funciona sozinho. A integração futura com o Alva Studio e o Easy Apps acontece por API, sem compartilhar código.

## Tecnologia da primeira versão

| Camada | Escolha |
|---|---|
| Tela | React 19, Vite, TypeScript |
| Visual | Tailwind v4, shadcn/ui (Radix), Lucide |
| Animação | Motion |
| Dados na tela | TanStack Query |
| Rotas | React Router |
| Servidor | Node 22, Hono |
| Banco | Postgres, Drizzle (a fila de tarefas é uma tabela simples) |
| Provedores | Apify, OpenRouter, Jev, izi, cada um em uma peça separada |

## Fora da primeira versão

Entra quando uma tela pedir: ffmpeg, sharp, pg-boss (a fila já nasceu como tabela simples), TanStack Table, gráficos, comando ⌘K, GSAP (página de abertura), Playwright, Better Auth (versão hospedada), Docker Compose e GitHub Actions (abertura do código).

As tabelas já nascem com um dono em cada registro, para o login entrar depois sem refazer nada.

## Leitura de vídeo (decidido em 2 de outubro de 2026)

- O leitor padrão é o `gemini-3.5-flash-lite`: US$ 0,30 de entrada e US$ 2,50 de saída por milhão de tokens.
- O `gemini-2.5-flash-lite` não aceita contas novas (erro 404). O `gemini-3.8-flash` ficou sobrecarregado (erro 503) durante os testes.
- Em 7 Reels, o custo foi de US$ 0,03. A transcrição saiu melhor que a do Whisper (pegou o final cortado e acertou nomes).
- A descrição visual é mais rasa que a leitura por quadros. A decisão é aceitar isso por enquanto.
- O preço dos modelos 3.6, 3.7 e 3.8 flash dobra em 1º de janeiro de 2027 (entrada de US$ 0,75 para US$ 1,50). Isso entra na conta dos créditos da versão hospedada.

## Servidor (feito em 2 de outubro de 2026)

- A fila é uma tabela. O operário pega uma linha por vez com `FOR UPDATE SKIP LOCKED`, então dois operários nunca pegam a mesma.
- Falha passageira volta para a fila com espera de 15 s, 30 s, 60 s, até 10 min. Falha permanente marca a tarefa como falhou.
- Todo gasto vira linha na tabela `custos`. O teto diário (`ORCAMENTO_USD_DIA`) pausa a fila por 1 hora sem gastar tentativa.
- O caminho de cada vídeo é conferido para nunca sair da pasta `storage/`.
- O servidor escuta só em `127.0.0.1`. Sem login, ele não deve ser exposto.
- Verificado de ponta a ponta com um Reel real: importar, fila, Gemini, leitura salva, custo registrado (US$ 0,010 por Reel de 28 s).

## Chaves dentro do app (decidido em 2 de outubro de 2026)

- A pessoa cola cada chave em Configurações. O servidor confere a chave no próprio serviço antes de guardar e recusa a que não funciona.
- A chave é cifrada (AES-256-GCM) e guardada no banco. O valor nunca volta para a tela: a API só informa se a chave existe e de onde vem.
- A chave mestra que cifra o cofre fica em `storage/.chave-mestra` (permissão só do dono) ou na variável `CHAVE_MESTRA`.
- A chave guardada pelo app vence a variável de ambiente.
- A API recusa pedidos cujo endereço ou origem não sejam da própria máquina. Isso protege o cofre de sites de fora usando o navegador local.
- Na versão hospedada, o cofre passa a ser por empresa e a chave mestra sai do arquivo para um serviço de chaves.

## Jev: rótulos e nota (feito em 2 de outubro de 2026)

- O Jev recebe só o roteiro (fala em trechos, ou a descrição das imagens quando não há fala). Nunca recebe curtidas, alcance nem legenda.
- Oito perguntas por publicação (tema, abertura, mecanismo, estrutura, apoio, emoção, conselho, chamada final) mais o papel de cada trecho.
- Só rótulos com confiança de 0,6 ou mais entram nos padrões. O custo é de US$ 0,042 por milhão de tokens de entrada (cerca de US$ 0,0004 por Reel).
- A nota (0 a 100) compara a publicação com a mediana do mesmo formato no mesmo perfil: 45 pontos de alcance ou interações, 20 de curtidas, 15 de comentários, 10 de conselho aplicável e 10 de clareza da leitura. Sem números de desempenho, não há nota.

## Coleta pelo Apify (feito em 2 de outubro de 2026)

- Ator: `apify/instagram-post-scraper` com dados detalhados. Traz vídeo, imagem e carrossel, com curtidas, comentários e visualizações.
- Preço medido: US$ 0,0027 por publicação (US$ 0,0017 do post mais US$ 0,001 dos detalhes). Cinco publicações custaram US$ 0,0135.
- O Apify recebe um teto de gasto (`maxTotalChargeUsd`) e para sozinho nele. O identificador da coleta é guardado na tarefa: se o servidor cair, a tarefa retoma a mesma coleta em vez de pagar outra.
- O custo real só fica certo alguns segundos depois do fim da coleta, então o servidor espera 4 segundos e lê de novo. Sem esse cuidado, a primeira coleta foi registrada como US$ 0 (corrigido).
- Capa e vídeo são baixados logo depois da coleta, porque os links do Instagram expiram em horas. A mídia fica em `storage/` e nunca sai da máquina.
- A janela de análise mostra a estimativa de custo antes do clique, e o clique autoriza o gasto. O servidor recusa a análise que estoura o limite do dia.
- A leitura supõe que metade das publicações seja vídeo. Em teste real, uma coleta de 5 publicações trouxe 2 vídeos.
- A nota só existe com pelo menos 3 vídeos lidos no perfil; antes disso a mediana do formato não diz nada.

## Leitura de imagem e carrossel (feito em 2 de outubro de 2026)

- O Gemini recebe a imagem, ou as lâminas do carrossel em ordem (até 10), dentro do próprio pedido. O tipo de cada arquivo é conferido pelos primeiros bytes, nunca pelo nome.
- Resposta no mesmo formato da leitura de vídeo: texto escrito em cada lâmina, descrição visual, resumo, gancho e anatomia. Assim a tela, o Jev e a nota não precisam de caminhos separados.
- Custo medido: US$ 0,0053 por publicação de imagem ou carrossel no Gemini, mais US$ 0,00025 do Jev (4 publicações custaram US$ 0,022 no total).
- O Jev recebe o texto das lâminas, a descrição da arte e a legenda do post (o conteúdo de uma publicação estática está nesses três lugares). Para vídeo com fala continua sem a legenda. Nunca recebe curtidas, comentários nem alcance.
- A nota usa interações (curtidas mais comentários) para imagem e carrossel, e alcance para vídeo, sempre contra a mediana do mesmo formato no mesmo perfil.
- Uma publicação já lida não é paga de novo: duas coletas seguidas do mesmo perfil só leem o que ainda não foi lido. Publicações coletadas antes desta etapa (`sem_leitor`) voltam para a fila na próxima coleta do perfil.
- A estimativa da janela de análise supõe metade vídeo e metade imagem ou carrossel.

## Ordem de construção recomendada (2 de outubro de 2026, aguardando o voto do Tai)

1. Clonar criativo pelo izi, com uma "referência" genérica (hoje: imagem e carrossel do orgânico). É onde está a incerteza: conexão com o izi, custo, limite do dia e fidelidade do clone.
2. Anúncios (coleta na Biblioteca de Anúncios, leitura, classificação, ranking por dias no ar), como mais uma fonte de referência.
3. Área Criar que junta as fontes.

O izi aceita app externo por MCP sobre HTTPS, com chave que tem validade e limites por dia e por execução (documentado em `izi/docs/HANDOFF-CONEXAO-AGENTES.md`). O desenho da tela está em `docs/wireframes/clonar-criativo.html` e publicado como artefato.

## Clonar criativo pelo Gemini (3 de outubro de 2026)

- O Tai decidiu testar o clone com o Gemini antes de ligar o izi. O gerador fica numa camada trocável: hoje só o Gemini.
- Níveis (preço por imagem de 1K, plano pago): Econômico `gemini-3.1-flash-lite-image` US$ 0,0336, Padrão `gemini-3.1-flash-image` US$ 0,067 (sugerido), Pro `gemini-3-pro-image` US$ 0,134. O `gemini-2.5-flash-image` encerra em 2 de outubro de 2026 e não é usado.
- Marca sempre fica salva (nome, o que vende, público, oferta, tom, até 6 cores, logo e fotos) e se escolhe numa lista. Marca já usada em clone não é apagada.
- Plano de textos: o Gemini reescreve cada lâmina na voz da marca. Dado que só a marca poderia informar vira `[PREENCHER]` e a geração só segue depois de completar. Alertas (promessa de resultado, preço, saúde) são informativos.
- Cada lâmina gera uma imagem. A primeira sai antes e entra como âncora de estilo nas demais, para o carrossel ter a mesma cara.
- A autorização leva o valor mostrado na tela e o servidor recusa se o custo real for maior. O teto do dia (`ORCAMENTO_USD_DIA`) vale para a geração também.
- Verificado: marcas, materiais, plano de textos (US$ 0,002) e a trava de autorização. NÃO verificado: imagem gerada de verdade, porque a chave do Gemini está no plano gratuito e o Google devolve 429 "free tier limit 0" para modelos de imagem.

## Gerador de imagem: izi primeiro (3 de outubro de 2026)

Contexto: o Google exige recarga mínima de R$ 30 para liberar imagem no Gemini, e o Tai só usa os créditos do izi (16.715 créditos de saldo em 3 de outubro de 2026). Decisão: o app ganhou uma camada de geradores, e o izi virou o gerador sugerido quando está configurado. O Gemini continua disponível.

| | Gemini direto | izi (Easy App) | OpenRouter |
|---|---|---|---|
| Para começar | recarga mínima de R$ 30 | créditos que o Tai já tem | recarga a partir de US$ 5 (segundo o Tai) |
| Modelos | Nano Banana 2 Lite, 2 e Pro | Seedream 5 Pro, GPT Image 2 e Nano Banana Pro | os mesmos do Google, GPT Image e outros |
| Preço por imagem | US$ 0,034, 0,067 e 0,134 | 5 créditos (Rápido), 14 (Pro) | os mesmos preços do Google no catálogo |
| Referências | sim | sim, até 10 por imagem (Seedream) | sim, em `input_references` |
| Verificado | cotação não (erro 429) | cotação real e saldo; geração ainda não | só catálogo e documentação |

- O izi é chamado como servidor MCP por HTTPS: `initialize`, depois `tools/call` com `izi_preparar_upload_imagem`, `izi_finalizar_upload_imagem`, `izi_cotar` ou `izi_lab_cotar`, `izi_gerar` ou `izi_lab_gerar` e `izi_status`. A chave fica cifrada. O endereço do servidor do Easy App é um padrão embutido no app (quem usa só cola a chave); `IZI_MCP_URL` permite apontar para outro servidor, e o endereço só é aceito com https.
- Nível Rápido: app Criativos, via `referencia-editor`, motor escolhido pelo izi (hoje Seedream 5 Pro, 5 créditos). Nível Pro: Lab, `google/nano-banana-pro/edit`, 14 créditos.
- O preço é recotado na hora de gerar. Se passar do que o Tai autorizou, nada é gerado nem cobrado.
- A chave de idempotência é estável por tarefa. Resposta incerta do izi (queda, erro 5xx) não é reenviada sozinha: o app avisa para conferir o histórico no izi. O identificador da execução fica guardado na tarefa, e uma retomada só acompanha a mesma geração.
- A conexão usada pelo Claude para consultar o izi tem teto de 100 créditos por dia e 30 por execução (6 imagens no Rápido). Uma chave nova, criada em Conta, Conectar agentes, deve ter limites maiores.
- NÃO verificado: o formato exato das respostas de `izi_gerar` e `izi_status`. A leitura é tolerante, e se não reconhecer a resposta a mensagem de erro mostra o que veio.
- OpenRouter não foi construído. A documentação lista uma API de imagem (`/api/v1/images`) com `input_references`, resultado em base64 e cobrança só pelas imagens concluídas.

## Gemini sem créditos (3 de outubro de 2026)

- A conta do Google do Tai entrou no plano pré-pago com saldo zerado. Desde então o Gemini responde erro 402 a **qualquer** chamada, inclusive as de texto que antes passavam no plano gratuito. Isso afeta a leitura de vídeo, imagem e carrossel de análises novas e a sugestão de textos do clone.
- A sugestão de textos do clone já não trava o fluxo: se o Gemini falhar, o clone nasce com os textos originais copiados, um aviso claro e a pessoa reescreve à mão.
- Leitura de análises novas continua dependendo do Gemini. Alternativas a decidir: pôr crédito no Google, ou ler pelo OpenRouter (modelos Gemini no mesmo preço, com `video_url` e imagens) ou pelos modelos de texto e visão do izi.
- A tela passou a mostrar a mensagem real quando o servidor responde 5xx com explicação (antes mostrava "não consegui falar com o servidor").

## Tudo pelo OpenRouter (3 de outubro de 2026)

- O Tai decidiu vender o Clonador como produto de entrada (R$ 97): a pessoa configura poucas chaves e já usa tudo. O Gemini direto saiu do app. O OpenRouter faz leitura de vídeo e imagem, texto do clone e geração de imagem, com a mesma chave.
- Chaves necessárias: Apify, Jev e OpenRouter. O izi continua como gerador opcional.
- Formato (conferido na documentação do OpenRouter): vídeo vai em `video_url` com base64, imagem em `image_url`, imagem gerada volta em `message.images` como data URL. Cada resposta traz `usage.cost` em dólar, e o app grava esse valor. Sem ele, estima pelo preço por token.
- Modelo de leitura: `google/gemini-3.5-flash-lite`, o mesmo de antes, no mesmo preço do Google (US$ 0,30 entrada e US$ 2,50 saída por milhão). Níveis de imagem: `google/gemini-3.1-flash-lite-image`, `google/gemini-3.1-flash-image` e `google/gemini-3-pro-image`.
- Validação da chave: `GET /key` do OpenRouter, que não gasta nada. Verificado com chave falsa (recusada, nada salvo).
- Limite novo: o vídeo vai no pedido em base64, então o app recusa vídeo acima de 14 MB (os 2 vídeos de teste têm 12,2 e 1,4 MB). O limite real do OpenRouter não foi medido.
- OpenRouter também gera vídeo (`POST /videos`, com consulta de andamento, modelos listados em `GET /videos/models`). Não usado: o Clonador ainda não clona vídeo.
- `GET /credits` exige chave de gerenciamento, então o cartão de Configurações não mostra saldo do OpenRouter.
- Migração 0005: clones antigos com gerador "gemini" viram "openrouter" e o padrão da coluna muda.
- Verificado ao vivo em 3 de outubro de 2026, com teto autorizado de US$ 0,15 (gasto total: cerca de US$ 0,08):
  - Leitura de um Reel de 12,2 MB (28 s): 8.073 tokens de entrada e 2.662 de saída, US$ 0,0091, cerca de 20 s. Veio com fala (16 trechos), texto na tela (81) e anatomia. Classificação do Jev em seguida, US$ 0,0004.
  - Sugestão de textos de um clone: US$ 0,0019.
  - Imagem no nível Padrão (`google/gemini-3.1-flash-image`, 4:5): 928 x 1152, US$ 0,0685 cobrado pelo OpenRouter, cerca de 15 s. Estrutura, logo e cor da marca aplicados, texto novo em português com acentos corretos.
- Observação do teste: a imagem gerada reproduz quase igual os personagens desenhados da referência (arte de terceiro). Para publicar, trocar os personagens ou instruir o gerador a recriar a ilustração.
- NÃO verificado: o limite real de tamanho de vídeo do OpenRouter (o vídeo de 12,2 MB passou), se os termos do OpenRouter permitem revender o uso, a taxa e o mínimo de recarga.
- Ideia em estudo do Tai: o Easy expor um endereço no mesmo formato do OpenRouter, para a versão hospedada cobrar créditos. Basta trocar `OPENROUTER_BASE_URL`.

## Inspiração, não cópia (3 de outubro de 2026)

- Teste real mostrou que o clone saiu idêntico ao original: mesmos personagens, mesma posição das frases, até o bordão do balão. O Tai viu risco jurídico e pediu que o clone seja inspirado na ideia, nunca uma cópia.
- Mudanças: (1) o gerador de imagem **não recebe mais a imagem original**; recebe só o texto novo, a função da lâmina, a marca, o logo, as fotos e a lâmina âncora; (2) o texto original **não vai ao modelo**, que recebe a ideia do post, a estrutura (anatomia) e o tamanho de cada lâmina, com a ordem de trocar o ângulo e não parafrasear; (3) alerta "muito parecido com o original" quando o texto novo repete 60% ou mais das palavras de conteúdo (pega cópia literal, não paráfrase); (4) o nível Rápido do izi saiu, porque ele usava um app que edita a imagem de referência; sobra o Pro (Lab, Nano Banana Pro), que aceita só imagens da marca; (5) a tela diz com todas as letras que a imagem original não é enviada.
- NÃO verificado: quão boa fica a peça sem ver a referência. Falta um teste real (1 imagem, cerca de US$ 0,07).

## Anúncios, concorrentes e o resto do app (3 de outubro de 2026)

- Ordem aprovada pelo Tai, sem perguntas: construir tudo o que o artefato antigo "Clonador de Criativos" tinha (Novo pedido, Anúncios, Concorrentes, Orgânico, Materiais, Custos) mais uma área Criativos, deixar pronto e testar tudo de uma vez.
- Anúncios reaproveitam a mesma tabela de publicações (o anunciante é um perfil da plataforma `meta_ads`, o anúncio é uma publicação com os dados de anúncio em `anuncio`). Assim a leitura, a classificação, o painel e o clone valem para anúncio sem código duplicado. Pedidos (`pedidos`) e o vínculo com os anúncios (`pedido_anuncios`) são tabelas novas.
- Coleta: ator `apify/facebook-ads-scraper`, a partir de endereços de busca da Ad Library (por palavra: `q=` com `search_type=keyword_unordered`; por site: o domínio como `q`, filtrado depois pelo destino do anúncio). Preço publicado: US$ 0,0058 por anúncio (plano gratuito). Busca por site pede o dobro de anúncios, porque descarta os que só citam o domínio.
- Formato lido da documentação do ator (exemplo de saída). NÃO verificado ao vivo: nenhum pedido real foi feito, para não gastar. O leitor tolera variações (anúncio dinâmico só com vídeos, imagem solta, carrossel por cartões) e descarta o que não tem mídia.
- Vídeo de anúncio: baixa a versão menor (SD), que cabe no limite de 14 MB do envio direto ao OpenRouter.
- Nota do anúncio: 80 pontos de tempo no ar (posição entre os anúncios do pedido) e 20 de clareza da leitura; precisa de 3 anúncios com data. A Meta não mostra curtidas nem gasto de anúncio comum.
- O Orgânico passou a listar só perfis do Instagram. A página inicial virou Novo pedido; o Orgânico foi para `/organico`.
- Verificado: 121 testes de unidade (22 deles de anúncios) e 7 de integração (API e banco reais, Apify simulado, banco separado), tipos, lint e build. As telas foram conferidas no navegador contra dados fictícios, no desktop e a 375 px (sem rolagem lateral), com cliques de verdade: formulário com validação, pedido que falha e a página trocando sozinha de "Coletando" para "Falhou", filtro por página de destino, painel do anúncio, abas Anúncios e Padrões, remoção com confirmação, etapa "Sua marca" do clonar.
- NÃO verificado: envio de arquivo na tela de Marcas pelo navegador (o agente testou a API por curl), pedido real no Apify, leitura real de anúncio, e as telas com mídia de verdade (os dados de teste não têm imagem guardada, então "Clonar" aparece bloqueado com o motivo).
- Correção no caminho: a migração do nível "rapido" do izi rodou vazia no servidor do Tai antes de ter conteúdo, então os dois rascunhos antigos foram acertados à mão e a edição de clone passou a aceitar nível que o gerador não tem mais, caindo no padrão.
- Fora desta rodada: Google Ads Transparency e TikTok como fontes, ler a página de vendas do concorrente, vídeo com avatar, vigia automático. Estão no `ROADMAP.md` do protótipo antigo.

## Ajustes de usabilidade, lote 1 (3 de outubro de 2026)

Vieram do primeiro teste visual do Tai.

- **Easy App escondido:** some de Configurações, do seletor de gerador do clone e de Custos (`lib/escondidos.ts`). O código continua. Rascunho antigo do Easy passa sozinho para o gerador visível.
- **Limite diário editável no app:** tabela `ajustes`, rotas `GET` e `PUT /api/ajustes`, botão "Mudar limite" em Custos (de US$ 0,10 a US$ 1.000). Vale na hora para coleta, leitura e geração. Sem ajuste salvo, vale `ORCAMENTO_USD_DIA` do ambiente.
- **Custo discreto:** em Novo pedido, Concorrentes e Analisar novo perfil, o painel de coleta e leitura virou uma linha pequena com o total e um cifrão que abre o detalhe (`CustoCompacto`). O valor continua à vista antes de gastar, que é a trava de segurança.
- **Custos mais curta:** Hoje e Este mês no topo, gráfico, "Onde o dinheiro foi" compacto com detalhes recolhidos, 5 últimos gastos, e o preço de cada etapa numa janelinha.
- **Marcas em cartões:** vitrine de até 3 imagens (logo primeiro, tipo "outro" fora), nome, descrição e cores. Clicar abre o editor num painel, com aviso "Descartar alterações?".
- **Criativos:** o "Voltar" do Clonar volta para onde a pessoa estava (parâmetro `de`). "Novo criativo" abre "O que você quer clonar?" com o que já foi analisado (anúncios e perfis) e as peças clonáveis, da melhor nota para a pior.
- Verificado: 121 testes de unidade, 9 de integração (limite editável e vitrine entraram), tipos, lint, build e as telas no navegador (desktop e 375 px) contra dados fictícios, com cliques de verdade. NÃO verificado: envio de arquivo pela tela de Marcas, e o clone gerando imagem com as imagens fictícias.

## Módulos (3 de outubro de 2026)

O Tai vai vender o Clonador por zip: Pesquisa como produto base, Criação como order bump e, depois, Funil como upsell. Cada zip precisa ter **todo o código** do módulo, nas pastas finais, mais a documentação de instalação. Um prompt solto não basta: quem compra pede reembolso se tiver de adivinhar.

- **Núcleo e módulos.** O núcleo guarda fila, cofre de chaves, custos, Configurações e o menu. Cada módulo é dono de cinco lugares (manifesto, lista de arquivos, pasta do servidor, pasta da tela, pasta de docs). Instalar só acrescenta arquivos desses cinco lugares.
- **Descoberta sem editar o núcleo.** O servidor lê `src/modulos/<id>/index.ts` ao ligar. A tela lê `src/modulos/*/index.tsx` por `import.meta.glob`. O módulo declara rotas, menu, tarefas e migrações no próprio `index`.
- **Banco por módulo.** Cada módulo traz migrações SQL numeradas (`migracoes/0001_<id>.sql`), aplicadas em ordem e registradas na tabela `_migracoes (modulo, arquivo)`. O Drizzle deixou de gerar migrações (a pasta `drizzle/` e o `drizzle-kit` saíram). Banco do app antigo é **adotado**: as migrações iniciais de Pesquisa e Criação são marcadas como feitas, e as novas rodam normalmente. Um módulo novo nunca é adotado.
- **Sem chave estrangeira entre módulos.** `custos.publicacaoId` e `pedidos.marcaId` viraram uuid simples. A Pesquisa pergunta pela marca por um serviço que a Criação registra (`marcas.nomes`, `marcas.existe`); sem Criação, escolher marca responde 409 com explicação.
- **Encaixes na tela.** Pontos livres que um módulo deixa para outro preencher: `pesquisa:clonar` (botão "Clonar este criativo"), `pesquisa:novo-pedido-marca` (escolha de marca), `cabecalho` e `menu-rodape` (aviso de demonstração). Sem o módulo que preenche, aparece "faz parte do módulo X, que não está instalado".
- **Fronteiras com teste.** `src/fronteiras.test.ts` lê as duas árvores (servidor e tela) e falha se o núcleo importar um módulo ou se um módulo importar outro que não declarou em `depende`. Provado com uma violação plantada de propósito.
- **Zip que espelha o projeto.** Cada arquivo já está no caminho final. O comando `pnpm modulo instalar` confere cada arquivo por SHA-256 contra a lista, recusa qualquer caminho fora do módulo (inclusive `../`), recusa arquivo que o cliente editou (só passa com `--sobrescrever`, com cópia em `.clonador-backup`) e não volta a uma versão mais antiga. O mesmo conteúdo gera o mesmo zip, byte a byte.
- **Documentação gerada.** O `INSTALAR.md` de cada módulo e o do pacote base saem do manifesto e da lista de arquivos, com o caminho automático, o manual, a lista de onde cada arquivo vai, a verificação e como remover. Fica fora dos pacotes o que só serve a quem desenvolve (wireframes, este arquivo, o teste de instalação, a semente de dados fictícios).
- **Teste de instalação do zero** (`pnpm pacotes:testar`): gera os zips, descompacta o base numa pasta vazia, instala com o lockfile, roda tipos, lint, build e testes, liga o servidor num banco novo, instala a Criação por cima, confere que nenhum arquivo do núcleo mudou, religa, e prova as proteções (conflito, remoção, reinstalação). 61 verificações passaram em 3 de outubro de 2026.
- **Limite conhecido:** módulo que precise de pacote npm novo ainda não é suportado (o `package.json` é do núcleo). Os módulos de hoje não precisam.
- Verificado: 147 testes com banco (os 18 do instalador entre eles), tipos, lint, build, o servidor sobe em banco novo e na cópia do banco do Tai (adoção), e as telas no navegador (menu, rotas, botão Clonar vindo da Criação, escolha de marca vindo da Criação).

## Aparência e idiomas (3 de outubro de 2026)

- **Tema:** claro, escuro e do sistema, com duas paletas inteiras. Só `--brand` (e `--on-brand`, o texto sobre ela) mudam em tempo de execução: fundos, cartões, bordas e gráficos nascem da cor de destaque por `color-mix`, então o app todo acompanha a cor escolhida. As oito cores prontas foram escolhidas para o texto branco ler bem em cima (contraste de pelo menos 4,5); Laranja e Âmbar levam texto escuro, e qualquer cor digitada à mão escolhe sozinha entre branco e tinta.
- **Fundo de luz:** três manchas de gradiente na cor de destaque, só com `transform`, atrás de tudo (animado, parado ou desligado; suave, normal ou forte). Respeita "reduzir movimento" do sistema. Sem GSAP: a biblioteca `motion`, que o app já tinha, faz a entrada de página; o fundo é CSS puro.
- **Onde cada escolha mora:** nome, logo, cor de destaque e idiomas ficam no servidor (valem para a instalação inteira, por isso servem à revenda); tema, movimento e intensidade do fundo ficam no navegador. O último valor do servidor fica em cache no navegador, e o `index.html` o aplica antes da primeira pintura, para a tela não piscar.
- **White label:** nome (até 40 letras) e logo (PNG, JPG ou WebP, reduzido a 256 px no navegador, até 2 MB no servidor, tipo conferido pelos primeiros bytes, nunca SVG). O nome vai ao menu e à aba; o logo vai ao menu e ao ícone da aba. Sem logo, o ícone da aba usa a cor de destaque.
- **Ícones:** todos já eram Lucide. O ícone do item aberto no menu ganha a cor do produto.
- **Idiomas (pt, en, es):** dicionários planos por módulo (`i18n/{pt,en,es}.ts`), no núcleo, em cada módulo da tela e em cada módulo do servidor, com o motor próprio de `t()` (plural por `_one`/`_other`, valores `{nome}`, marcação `<tag>` pelo componente `Trans`). O português é a fonte. Trocar o idioma recomeça a tela inteira. Primeira abertura: idioma do navegador, guardado no servidor. Testes (`i18n/tela.test.ts`, `i18n/completude.test.ts`) falham se faltar chave, se um `{valor}` sumir, se o código pedir chave que não existe, se sobrar chave sem uso ou se houver travessão. Guia em `docs/modulos/IDIOMAS.md`.
- **Idioma do que a IA escreve:** escolha separada (o mesmo do app, um idioma fixo ou o da referência).

## Orgânico com várias redes, atualização e agenda (3 de outubro de 2026)

Era o Lote 2 e 2b do plano aprovado, que ainda não tinha sido construído.

- **Perfil acompanhado.** Nova tabela `acompanhados` (marca ou criador), com uma conta por rede em `perfis` (`acompanhado_id`, `foto_caminho`, `seguidores_em`). A migração `0003_redes_e_agenda.sql` transforma cada perfil que já existia num acompanhado de mesmo id. Ensaiada numa cópia do banco real antes de aplicar: o Pedro Sobral e as 6 publicações passaram intactos.
- **Quatro redes, um adaptador cada** (`redes/`): nome da conta, endereço, estimativa de custo, pedido ao Apify e leitura da resposta. Atores: `apify~instagram-post-scraper` (e `instagram-profile-scraper` para seguidores e foto, US$ 0,0026), `clockworks~tiktok-profile-scraper` (US$ 0,003 por vídeo, mais US$ 0,0013 para baixar o arquivo e mais US$ 0,0013 com filtro de data), `apify~facebook-posts-scraper` (US$ 0,005 por post, US$ 0,001 para iniciar e US$ 0,002 com filtro de data), `streamers~youtube-channel-scraper` (US$ 0,0013 por vídeo). Entradas e saídas conferidas na documentação pública de cada ator em 3 de outubro de 2026. **Nenhum dos três atores novos rodou ao vivo ainda**: o primeiro pedido real em cada rede custa centavos e dirá se algum campo precisa de ajuste.
- **Leitura por IA onde há arquivo.** Instagram e TikTok (com `shouldDownloadVideos`) são lidos como antes. Facebook lê post de imagem e vídeo que a página entregue com arquivo. YouTube não entrega o arquivo: fica com título, números e capa (`sem_leitor`), sem nota.
- **Taxa de engajamento** = (curtidas + comentários) ÷ seguidores no dia da coleta (`publicacoes.seguidores_na_coleta`); a do perfil é a mediana das publicações. Sem seguidores guardados, não há taxa (nunca zero inventado). Publicação antiga só ganha taxa depois de uma atualização.
- **Atualizar** busca a partir da publicação mais nova que já existe, menos 2 dias (as últimas ganham números novos), pelo filtro de data de cada ator. Mostra o custo máximo antes; coleta que já está na fila não se repete.
- **Atualizar sozinho** (`agendas`): a cada 1, 7, 14 ou 30 dias, de 3 a 50 publicações por conta. Relógio no servidor (confere a cada 10 minutos; a primeira conferência, 30 segundos depois de ligar). Agenda vencida roda uma vez só, mesmo com o servidor desligado por semanas. Cada coleta respeita o limite diário de gasto e espera quando ele estoura. Só roda com o servidor ligado.
- **Fotos de perfil** guardadas em `storage/fotos/<rede>/<conta>.jpg` e servidas pela API; sem foto, as iniciais.
- Verificado: 239 testes do servidor com banco (9 novos de ponta a ponta com o Apify simulado), 24 da tela, tipos, lint, as telas no navegador com os dados reais (visão geral por canal, janelas de atualizar, agenda e adicionar TikTok com a estimativa de custo).

## Busca por palavra no Google (4 de outubro de 2026)

Era o Lote 3 do plano aprovado: achar concorrentes pelo que a pessoa digita no Google, ler as páginas que vendem e dizer o que elas têm em comum.

- **Dois passos, para o custo nunca surpreender.** O passo 1 busca no Google (`apify~google-search-scraper`, US$ 0,0045 por página de resultados, cerca de 10 resultados cada, mais US$ 0,001 para iniciar e US$ 0,0065 por página se a pessoa marcar os anúncios pagos) e classifica cada resultado pelo tipo (vende, pede contato, conteúdo, comparador, marketplace, institucional, rede social) só pelo título e pelo trecho do Google. O passo 2 só acontece depois que a pessoa marca quais páginas ler e vê a estimativa: o Apify abre as páginas (`apify~website-content-crawler`, uma execução só, estimativa inicial de US$ 0,008 por página; medido depois em US$ 0,0025, ver abaixo), o modelo de leitura descreve cada uma, o Jev responde oito perguntas fixas e, ao fim, um modelo mais forte (`OPENROUTER_MODELO_SINTESE`, padrão `anthropic/claude-sonnet-5.5`) escreve a síntese. As páginas que vendem ou pedem contato já vêm marcadas, até 10; o máximo por leitura é 15.
- **A posição no Google é indício, nunca prova de venda.** O Jev recebe o tipo e a descrição, nunca a posição. O prompt da síntese proíbe dizer que um padrão "converte" ou "funciona". A tela repete o aviso e sugere cruzar com quem anuncia há mais tempo: a página mostra quantos anúncios do mesmo domínio o app já guardou (sem gastar nada).
- **Contagem é código, escrita é modelo.** Quantas páginas têm cada resposta (e quantas estão entre as 5 primeiras) sai de `contarPadroes`, sem IA, e entra no prompt. O modelo só escreve a leitura.
- **Citação conferida.** Cada achado da síntese cita as páginas que o sustentam. Achado que cita página inexistente ou nenhuma é descartado (exceto "o que ninguém faz", que é ausência). A confiança é recalculada pelo número de páginas citadas (4 ou mais, alta; 2 ou 3, média; 1, baixa) e uma lacuna nunca passa de média. A síntese guarda quem é cada número citado, porque ler mais páginas depois muda a ordem.
- **Links da página lidos por código, não por IA** (`extrairLinks`): perfis de rede social, WhatsApp e endereços de checkout (Hotmart, Kiwify, Eduzz, Monetizze, Braip, PerfectPay, Greenn, Ticto, Yampi, Hubla, Cakto, Stripe, Pagar.me, Mercado Pago). O app só lê o endereço: nunca clica em pagamento nem compra. É a base do módulo Funil.
- **Anúncios pagos do Google** para a mesma palavra ficam guardados como uma foto do momento da busca e entram na síntese (campo à parte).
- **Tabelas novas** (`0004_buscas_google.sql`): `buscas_google` e `paginas_google`. Tarefas novas na fila: `buscar_google`, `classificar_resultados_google`, `ler_paginas_google`, `descrever_pagina_google`, `sintetizar_google`. A síntese dispara sozinha, uma vez só, quando a última página lida termina e há ao menos 2.
- **Núcleo mudou**: `gerarSintese` e `OPENROUTER_MODELO_SINTESE`. O núcleo e a Pesquisa sobem juntos para 1.2.0.
- **Conferido ao vivo**: a busca no Google (ver "Primeira busca real"). **Não conferido ao vivo**: a leitura das páginas (`website-content-crawler`) e a síntese. A tela foi conferida no navegador com uma busca fictícia (banco de teste).
- Verificado: 276 testes do servidor com banco (37 novos de unidade e de ponta a ponta com Apify, Jev e OpenRouter simulados), 24 da tela, tipos e lint. A busca real aconteceu depois (seção abaixo). A leitura de páginas e a síntese ainda não rodaram ao vivo.

## Primeira busca real no Google (4 de outubro de 2026)

Busca "curso de hof online", 30 resultados com anúncios pagos, feita pelo Tai. Falhou duas vezes antes de dar certo, e cada falha ensinou uma regra:

- **O ator do Google exige teto de US$ 0,50 por execução** (`minimalMaxTotalChargeUsd`, HTTP 400 `max-total-charge-usd-below-minimum`). O teto é só o limite; o que se paga são os eventos usados. Por isso `TETO_MINIMO_DA_BUSCA_USD`.
- **`languageCode` só aceita `pt-BR` e `pt-PT`**, não `pt` (HTTP 400 `invalid-input`). `idiomaDaPaginaDoGoogle`. Um teste confere que todo país da lista vai com país e idioma da lista de valores aceitos do ator.
- **A conta do Apify fecha depois do fim da execução.** A leitura 4 segundos depois deu US$ 0,023; o total final foi US$ 0,034, igual à estimativa. `esperarColeta` (núcleo) agora lê de novo até o total parar de mudar (duas leituras iguais, 3 segundos uma da outra, até 6 vezes). O custo gravado dessa busca foi corrigido à mão para US$ 0,034.
- **Estimativa de custo da busca conferida**: US$ 0,034 para 30 resultados (3 páginas) com anúncios pagos, igual ao cobrado. A leitura de páginas segue sem medida.
- **O Google mistura páginas de outros assuntos no fim da lista**: nos resultados 20 a 29 vieram delegacias, prefeituras e o TRE. O Jev agora recebe o que foi buscado e tem a classe `fora_do_assunto`, que sai da escolha automática e aparece esmaecida na tela.
- **Anúncios pagos chegam sujos do Apify**: o `url` é link de rastreio do Google (clicar cobra o anunciante e marca quem clicou, então nunca é guardado nem mostrado); o `displayedUrl` é o endereço público; o texto vem com título, nome e endereço colados na frente (separados por 8 espaços), às vezes com um bloco de JavaScript da página do Google no meio e com o começo de outro anúncio colado no fim. `enderecoDoAnuncio` e `limparTextoDeAnuncio` tratam isso, com testes feitos sobre amostras reais. Anúncios iguais (mesmo domínio e título) viram um só.
- A busca que falha ganhou o botão **Tentar de novo** (`POST /buscas-google/:id/repetir`, só para busca falhada).

## Tela da busca no Google refeita pelo uso (4 de outubro de 2026)

O Tai testou a busca real e relatou: a página era uma lista longa com "Passo 1, 2, 3"; o botão de ler ficava no fim; ao apertar, o botão virou "Ler 0 páginas marcadas" sem sinal nenhum de que a leitura tinha começado (ele achou que tinha travado); e o resultado ficava no fim da página, longe de quem entra para ver o resultado.

- **Faixa de ação fixa no topo** (`GooglePainel`), em qualquer aba: mostra o próximo passo e o botão de ler com o custo à vista. Estados: marcadas para ler (botão "Ler N páginas"), "Comecei a ler..." logo depois do clique, "Lendo as páginas: 5 de 12" com barra de progresso e o aviso de que dá para sair da tela, "Escrevendo a síntese...", "Pronto" com o botão "Ver o resultado", e a instrução de marcar páginas quando não há nada marcado. Nunca mais "Ler 0 páginas".
- **Três abas no lugar dos passos**: Resultado, Páginas (n) e Anúncios pagos (n). A busca abre direto no Resultado quando já houve leitura, e em Páginas quando ainda não.
- As citações da síntese no texto ("[9]") agora aparecem como o número da lista ("#10"), o mesmo das linhas da aba Páginas e dos botões.
- Aba Anúncios pagos: texto cortado em 4 linhas, só o endereço público, e um aviso de que o Google mostra poucos anúncios por busca e muda a cada hora. Cada busca real trouxe 5 anúncios, 3 diferentes; para ver todos os anúncios de um concorrente, a aba "Pelo site" (Meta). Fonte melhor para o Google, a avaliar no módulo Funil: o Centro de Transparência de Anúncios do Google (atores da comunidade, não conferidos).

## Custos medidos da leitura (4 de outubro de 2026)

Leitura real de 12 páginas da busca "curso de hof online": Apify `website-content-crawler` US$ 0,0299 (**US$ 0,0025 por página**, a estimativa era 0,008), descrição pelo modelo de leitura US$ 0,0016 por página, Jev US$ 0,00013 por página. As estimativas da tela foram corrigidas para 0,003, 0,002 e 0,00015 (arredondadas para cima).

**Defeito achado: a síntese foi cobrada 4 vezes (US$ 0,17 em vez de 0,043).** O modelo forte devolveu 3 vezes uma resposta que o código recusou e a tarefa tentava de novo, pagando cada tentativa. Causa provável: citações em formato torto (por exemplo "A1" para um anúncio pago) derrubavam a síntese inteira. Agora: a leitura aceita 3, "3", "#3", "[3]" e "A3"; um achado torto é descartado sozinho sem derrubar os outros; o JSON é extraído mesmo com frase antes ou depois; a síntese tem no máximo 2 tentativas. **Não confirmei a causa com a resposta bruta** (não era guardada).

## Primeiro pedido real de anúncios e um defeito de rede (4 de outubro de 2026)

- Pedido real autorizado: 10 anúncios por palavra ("curso de inglês online"). Coleta de US$ 0,058, igual à estimativa; os 10 foram baixados e lidos. Custo total do teste, com leituras e classificações, cerca de US$ 0,12.
- Defeito achado na atualização do Pedro Sobral: downloads de imagem do Instagram davam "fetch failed" (ETIMEDOUT em 285 ms). O Node 24 dá só 250 ms por tentativa de conexão (`autoSelectFamilyAttemptTimeout`) e os servidores de imagem ficam longe do Brasil; o `curl` funcionava e o `fetch` não. Correção: `net.setDefaultAutoSelectFamilyAttemptTimeout(3000)` no início do servidor. Se um `fetch` do Node falha rápido onde o `curl` funciona, olhe esse prazo antes de culpar o serviço.
- **Ainda aberto**: vídeo acima de 14 MB é recusado na leitura; publicação que esgota as tentativas de download fica "pendente" sem avisar quem usa.

## Projetos (4 de outubro de 2026)

Pedido do Tai: um seletor acima de "Novo pedido" para separar a pesquisa em Projeto A, B, C. Núcleo 1.3.0, Pesquisa 1.3.0, Criação 1.1.0.

- **O que é do projeto e o que é do app.** Pedidos, anúncios, perfis acompanhados, buscas no Google, marcas, criativos, custos e tarefas pertencem a um projeto. Chaves de API, limite diário de gasto, idioma e aparência valem para o app inteiro. As marcas ficam dentro de cada projeto (escolha do Tai).
- **Um projeto é uma linha de `espacos`.** A tabela não foi renomeada porque as migrações dos módulos a citam. "Projeto" é o nome na tela e na API (`/api/projetos`). A linha `...0001` é o primeiro projeto e também guarda a configuração do app (apelido `ESPACO_CONFIG`), por isso nunca poderá ser apagada.
- **O projeto viaja pelo contexto, não por parâmetro** (`apps/server/src/projeto-atual.ts`, `AsyncLocalStorage`). `projetoAtual()` dá erro fora de um contexto: nunca adivinha. O contexto abre em quatro lugares: a API (cabeçalho `X-Projeto`, `routes/escopo-de-projeto.ts`), cada tarefa da fila, a agenda e os scripts.
- **Sem cabeçalho:** leitura cai no projeto ativo mais antigo (scripts, testes, imagens pedidas por endereço); escrita que vem de um navegador (tem `Origin`) recebe 400 `projeto_ausente`. Projeto arquivado: 409 `projeto_arquivado`. Inexistente: 404. Rotas globais isentas: `/config /ajustes /aparencia /modulos /saude /projetos`.
- **Arquivar, nunca apagar.** Reversível, e sempre sobra pelo menos um projeto ativo. A agenda de um projeto arquivado para. Apagar projeto exigiria cascata nas tabelas dos módulos; fica para quando alguém pedir.
- **Mídia não mudou de lugar.** O mesmo id externo é o mesmo arquivo, então dois projetos que acompanham a mesma conta dividem o arquivo. O download grava em `.tmp` e renomeia, para dois operários não se atropelarem. As rotas que entregam arquivo (`/foto /capa /lamina /arquivo /imagens /baixar`) não filtram por projeto, porque `<img>` não manda cabeçalho. É organização, não segurança: um usuário, 127.0.0.1, ids uuid. Regra futura: só apagar mídia quando nenhuma linha apontar para ela.
- **Custos.** Cada custo grava o projeto. O limite diário e o gasto do dia continuam somando tudo. `/api/custos?escopo=todos` soma os projetos e a página tem "Este projeto | Todos os projetos".
- **Modo demonstração só com um projeto.** Quem cria o segundo vê telas vazias com chamada para ação, não perfis fictícios.
- **Pesquisa e Criação exigem o núcleo certo.** O manifesto ganhou `nucleoMinimo` ("1.3.0"), conferido ao instalar, ao verificar e ao carregar o módulo.
- **Teste canário de isolamento** (`apps/server/src/isolamento.integracao.test.ts`): semeia dados do projeto A, percorre toda rota registrada na API vista do projeto B e exige 404 nos ids do A, com o A intacto no fim. Pega também rotas de módulos futuros (o Funil).
- **Tela.** O projeto atual vive fora do React (`lib/projeto.ts`, `localStorage` `clonador-projeto`, sincroniza abas pelo evento `storage`). `servidor()` manda o cabeçalho em toda chamada. Ao trocar de projeto a tela cancela e esquece as consultas do projeto anterior, volta ao início se estava num detalhe e fica travada enquanto há gravação em andamento.
- **Ensaio antes do banco real:** `pg_dump` do real restaurado em `clonador_ensaio`, 16 tabelas com contagens idênticas, tudo no primeiro projeto, chaves, limite e custos intactos. No banco real a migração `0003_projetos.sql` entrou sozinha na subida, com as mesmas contagens.
- **Defeitos achados no ensaio e corrigidos:** (1) o contador animado da página Custos parado pela aba oculta do navegador de teste mostrava 79% do valor (não era erro de conta); (2) abrir o app com um projeto guardado que já estava arquivado mandava as primeiras chamadas com o projeto errado e deixava o erro na tela (a correção do projeto guardado agora sai na própria consulta da lista, antes de qualquer tela montar); (3) resposta 4xx era repetida 3 vezes antes do aviso aparecer (agora desiste na primeira).

## Etiquetas (4 de outubro de 2026)

Pedido do Tai: reunir tudo o que for de uma pessoa (Pedro Sobral) ou de um negócio em qualquer tela, sem digitar nada. O desenho aprovado está em `docs/superpowers/specs/2026-10-04-etiquetas-design.md`. Núcleo 1.4.0, Pesquisa 1.4.0, Criação 1.2.0.

- **Etiqueta = pessoa ou negócio, por projeto.** Nasce sozinha do nome de quem se acompanha (Orgânico), do nome da página que anuncia (Meta) e do domínio dos sites (pedido por site e páginas do Google). Os nomes se juntam quando a "chave" bate: minúsculas, sem acento, só letras e números (`Pedro Sobral`, `@pedrosobral` e `pedrosobral.com.br` dão `pedrosobral`). Quando não bate, o botão "Juntar com..." resolve; juntar não se desfaz.
- **Etiqueta que nasce só de página do Google nasce oculta** (decisão do Tai: uma busca de 29 páginas criava 15 etiquetas de sites). Ela aparece sozinha quando o mesmo nome surge como acompanhado, anunciante ou pedido por site. Ocultar ou mostrar à mão vale para sempre (`oculta_manual`).
- **Tipo pessoa ou negócio** pela IA, em lote: uma chamada para até 40 etiquetas visíveis novas (medido: US$ 0,0003 para 8 etiquetas; antes, uma chamada por etiqueta). Troca manual nunca é desfeita. Etiqueta oculta não é classificada até aparecer. Salvar a chave do OpenRouter depois classifica as que ficaram sem tipo.
- **Defeitos que a revisão achou e foram corrigidos antes de ir ao ar.** (1) Domínios de profissionais (`.adv.br`, `.med.br`), de governo da América Latina (`.gob.mx`) e de construtores de página fora da lista juntavam negócios diferentes numa etiqueta só: listas ampliadas e uma rede de segurança que recusa marca que seja palavra de sufixo ou plataforma. (2) Casar só pelo começo do nome gravava a chave curta e passava a puxar pessoas diferentes ("João Pedro Alves", "João Pedro", "João Pedro Barbosa"): o começo do nome só vale quando o lado curto vem de domínio, usuário ou rede, e nesse caso só os identificadores são gravados (`etiqueta_chaves.identificador`). (3) Uma tarefa paga por etiqueta entupia a fila numa busca com 100 anunciantes: virou lote. (4) Acompanhado cujo nome é só o @usuário fica com o nome coletado da conta e junta com a página de mesmo nome.
- **Como o app ficou limitado de propósito:** não existe apagar nem separar etiqueta (só juntar, renomear, trocar o tipo e ocultar); a etiqueta de página do Google exige que a página já tenha tipo (a IA do Jev precisa ter classificado); o endereço de rede social só liga a uma etiqueta que já existe, nunca cria.
- **Tela:** barra de etiquetas no alto de Anúncios, Concorrentes (as duas abas), Orgânico e Criativos (estado em `?etiqueta=`, some ao trocar de projeto), selos nos cartões, página "Pessoas e negócios" (`/etiquetas`) e a página de cada etiqueta, que reúne os cartões das outras telas. A Criação 1.2.0 usa componentes da Pesquisa 1.4.0: o manifesto só confere o núcleo, então os dois módulos devem ser atualizados juntos (pendência: manifesto com versão mínima do módulo do qual depende).
- **Conferido ao vivo** numa cópia do banco real (22 etiquetas: Pedro Sobral pessoa, 7 anunciantes negócio, 15 sites ocultos). A tela foi vista só em tema escuro.

## Mirar certo: varredura barata das páginas do Google (5 de outubro de 2026)

Pedido do Tai: achar a página certa antes de ler a fundo (na busca real, 0 de 12 páginas lidas tinham checkout). Desenho em `docs/superpowers/specs/2026-10-05-mirar-certo-design.md`. Pesquisa 1.5.0 (núcleo 1.4.0).

- **Varredura barata** (`varrer_paginas_google`): abre todas as páginas relevantes numa execução só do Apify (a tela estima US$ 0,008 por página; medido: 0,0025 em 12 páginas e 0,0073 em 5, porque o Apify cobra por uso do navegador), guarda texto, links (checkout, WhatsApp, redes) e preços, e NÃO chama modelo, Jev nem síntese. Nada varre sozinho: o botão "Varrer as páginas" mostra o custo e só o clique dispara. Estados novos `varrendo` e `varrida`.
- **A leitura funda não paga a coleta de novo**: página que já tem texto guardado vai direto para a descrição (custo de coleta zero). Página que falhou na VARREDURA (sem texto) pode ser varrida de novo, com o custo à vista; página que já tem texto nunca é reaberta.
- **Preço e "chamada de compra" por código** (`extrairPrecos`, `temSinalDeCompra`): preço cheio, "de X por Y", à vista e parcela ("12x de R$ 9,70"); descarta renda por extenso ("faturei R$ 50.000", "entre R$ 5.000 e R$ 20.000"), "mil", "k", valor zero ou acima de R$ 100.000 e números que continuam ("R$ 1.99700"). Efeito conhecido: "Ganhe 12x de R$ 9,70" e "entre R$ 97 e R$ 197" perdem o preço (conservador de propósito, para o selo "Com preço" não mostrar renda). Chamada de compra não conta newsletter, canal, "saber mais", "falar" nem "como comprar"; "assinar" só vale se o link vai para checkout.
- **Limite medido que a Fase 3 resolve:** nas 12 páginas reais já lidas ("curso de hof online") o texto guardado não tem nenhum "R$". Preço de página de venda costuma estar em imagem, e o crawler só traz texto. A varredura acha checkout, WhatsApp e preço quando estão em texto ou em link; preço em imagem só aparece com o print da página (Fase 3).
- **Primeira varredura real (5 de outubro de 2026, autorizada pelo Tai):** 5 páginas de "curso de hof online", 4 abriram e 1 não (`sescsp.org.br`). Custou **US$ 0,0367 contra os US$ 0,015 estimados**: a coleta é cobrada por uso do navegador (uma página tinha 19 mil caracteres), então a estimativa passou a US$ 0,008 por página. Achados: 1 preço (R$ 79,90 em `portalidea.com.br`), **nenhum checkout nem WhatsApp**. As páginas de venda reais (`facialacademy.com.br` em Framer, `letshof.com.br` em Wix) devolvem só imagens e texto: os botões de compra e o WhatsApp não aparecem no markdown do crawler. O que resolve isso são o print da página lido por IA e os links tirados do HTML da página (Fase 3).
- **Menos ruído na busca**: opção "Tirar governo, faculdade e tribunal" acrescenta `-site:gov.br -site:edu.br -site:jus.br` à consulta, só para o país Brasil e ligada por padrão. O termo guardado, mostrado e enviado ao Jev continua o digitado; `tira_ruido` guarda o valor EFETIVO (termo de 30 a 32 palavras não ganha os `-site:`).
- **Dados antigos**: ao ligar, o servidor preenche (uma vez, sem custo) `precos` e `sinal_de_compra` das páginas que já tinham texto guardado.
- **Corridas fechadas**: reservar páginas para varrer ou ler é um UPDATE atômico (dois cliques ou duas abas não cobram duas vezes) e a varredura só grava `varrida` em página ainda `varrendo`.
- **Revisão independente (opus) achou e foi corrigido:** cobrança repetida de página que já tinha texto; preço em negrito do markdown que sumia ("R$ **97**") e número que continua virando "R$ 1"; "chamada de compra" em portais ("Assinar", "Inscreva-se no canal"); busca ficando "buscada" com `tira_ruido` verdadeiro sem a consulta ter mudado; andamento da varredura mostrando "0 de 12" até o fim (a varredura é uma execução só e grava tudo no fim, então a tela mostra "Varrendo N páginas", sem razão).
- **Ainda aberto (não é desta fase):** se o servidor cair no meio de uma varredura ou leitura, a tarefa só é recuperada na próxima subida e só depois de 15 minutos (`queue.ts`), e a busca fica em "varrendo"; a leitura funda que esgota as tentativas passageiras pode deixar páginas em `na_fila`; o limite diário não conta gasto ainda em andamento (varreduras de buscas diferentes em sequência podem passar juntas do limite).

## Pesquisar do mesmo jeito: um pedido só (5 de outubro de 2026)

Pedido do Tai: todas as pesquisas deviam começar do mesmo jeito, mudando só a fonte. Desenho em `docs/superpowers/specs/2026-10-05-pesquisar-do-mesmo-jeito-design.md`. Núcleo 1.5.0, Pesquisa 1.6.0, Criação 1.3.0.

- **Modelo:** "Onde buscar" (Anúncios, Google, Redes sociais) x "Buscar por" (Palavra, Site, Perfil). Existe: Anúncios x Palavra, Anúncios x Site, Google x Palavra, Redes x Perfil. "Em breve" (desabilitado, com a dica escrita): Anúncios x Perfil, Google x Site (será "Mapear um site"), Redes x Palavra. Combinação sem sentido (Google x Perfil, Redes x Site) não aparece.
- **A página Novo pedido (`/`) é o único lugar de começar um pedido** (decisão minha, página e não janelinha: já tem custo e opções à vista). O endereço guarda a escolha (`?fonte=` e `?por=`); `?tipo=` antigo continua valendo. Cada combinação guarda o que foi digitado.
- **Cada tela virou histórico** (lista, barra de etiquetas e botão "Novo pedido" na fonte certa). Menu: Novo pedido, **Anúncios** (pedidos por palavra e por site juntos, cada cartão marcado), **Google**, **Redes sociais**, Pessoas e negócios. "Concorrentes" e "Orgânico" saíram do menu; `/concorrentes`, `/concorrentes/google` e `/organico` redirecionam (a etiqueta escolhida na URL é preservada) e os endereços de detalhe continuam iguais. A janelinha "Analisar novo perfil" e o formulário próprio de Concorrentes foram removidos.
- **País nos Anúncios** (`pedidos.pais`, migração 0007; nulo vale Brasil): antes a busca era sempre no Brasil. Mesmos 12 países do Google. **Não confirmei** com a Meta se aceita todos os códigos (por exemplo `GB`): só se saberá no primeiro pedido real em cada país.
- **Marca opcional também no Google** (o servidor já aceitava).
- **Criativos fica como está** ("Novo criativo" cria uma peça, não é pesquisa), com os nomes novos nos botões e no seletor de origem.
- **Mexeu no núcleo da tela de forma compatível:** `Segmentado` aceita opção desabilitada com dica; o menu aceita vários prefixos por item e marca o item que cobre mais do endereço.

## Favoritos de pessoas e negócios (5 de outubro de 2026)

Pedido do Tai: separar "favoritos que você acompanha" das "outras empresas que já apareceram" (BYU, Grupo Uninter e Santander não interessam, Pedro Sobral interessa). Desenho em `docs/superpowers/specs/2026-10-05-favoritos-design.md`. Pesquisa 1.7.0.

- **Etiqueta ganha `favorita`.** Quem se acompanha em Redes sociais nasce favorito (a migração `0008` marca as que já existiam: Pedro Sobral). As outras ganham estrela à mão. A escolha manual vale para sempre (`favorita_manual`): o app nunca a desfaz.
- **Favoritar uma etiqueta oculta a mostra** (e a escolha de ocultar fica manual). Um favorito nunca fica escondido: o botão Ocultar fica desabilitado na página de um favorito (o servidor ainda aceita ocultar sozinho uma favorita, a tela não oferece).
- **Juntar:** o destino fica favorito se a origem ou ele eram, a não ser que o destino tenha escolha manual.
- **Tela:** a página "Pessoas e negócios" tem dois grupos, "Favoritos" (padrão) e "Apareceram nas pesquisas" (`?grupo=`), com a mesma busca, filtro Pessoas/Negócios e "Mostrar ocultas". A barra de etiquetas das listas mostra os favoritos primeiro, e os demais ficam atrás de "Outros (N)" quando a lista tem pelo menos um favorito. Os selos dos cartões trazem os favoritos à frente, com uma estrelinha. A estrela troca na hora e volta atrás se o servidor recusar.
- **Limites conhecidos:** apagar um acompanhado não tira a estrela da etiqueta; a busca da barra não abre o "Outros" sozinha (só mostra quantos achou atrás do botão); favoritar anúncios, páginas e posts soltos fica para a etapa do Lead ideal.

## Leitura funda, parte A: leitura mais rica e Modelo de página (5 de outubro de 2026)

Pedido do Tai (Fase 3 do plano): ter, a partir das páginas lidas, o roteiro de uma landing nova. Desenho em `docs/superpowers/specs/2026-10-05-leitura-funda-modelo-design.md`. Pesquisa 1.8.0 (núcleo 1.5.0).

- **Dividi a fase em duas porque o Apify mostrou por que as páginas de venda voltavam sem botão nem WhatsApp** (lido no esquema público do ator, sem gasto): o texto padrão usa o Mozilla Readability, que joga fora botões, rodapé e links soltos, e o print só funciona com `crawlerType: playwright:firefox` (hoje usamos `playwright:adaptive`). Qual combinação de opções devolve os botões, e em que formato e tamanho vem o print, só um teste real mostra: é a **parte B** (print da página lido por IA e links do HTML), que fica para depois do OK do Tai a um teste de poucos centavos. O servidor tem 6 dependências e nenhuma biblioteca de imagem, então cortar um print comprido em fatias também depende do formato real (escrever um decodificador de PNG mínimo ou mandar a imagem inteira).
- **Leitura v2** (só acrescenta campos, a antiga continua válida): títulos principais, seções em ordem com função, resumo e uma frase de exemplo copiada da página, perguntas frequentes, bônus e o "de X por Y". A leitura ficou mais tolerante também nos campos antigos (campo nulo ou torto vira vazio e item torto some, em vez de derrubar a leitura e fazer a tarefa pagar o modelo de novo).
- **Reler com a leitura nova**: refaz a descrição a partir do texto guardado, sem Apify e sem Jev; não dispara síntese nem modelo. Se a releitura falhar na última tentativa, a página volta a `lida` com a leitura antiga e o motivo em `erro`.
- **Modelo de página**: uma chamada ao modelo forte (no máximo 2 tentativas, só quando a pessoa clica; as 20 páginas mais bem colocadas entram) devolve o roteiro (de 6 a 14 seções com função, o que faz, por quê e exemplos), ângulos de copy, frases de referência, diferenciais (hipótese, não prova) e ressalvas. **Inspiração, não cópia:** só vale frase que consta na leitura da página citada (conferida em código, sem acento nem caixa, por palavra inteira); a tela marca cada uma como "referência, não copie" com a página de origem; "Copiar roteiro" deixa as frases de fora, a menos que a pessoa marque.
- **Custos são palpites até o primeiro teste real:** US$ 0,004 por página na releitura (a v1 media 0,0016) e US$ 0,06 para o modelo (a síntese media 0,043). O Apify ensinou que estimativa de custo errada acontece: conferir com o gasto real.
- **Limites conhecidos:** se uma primeira leitura e uma releitura correm juntas e a releitura termina por último, a síntese não dispara sozinha (fica o botão); gerar o modelo enquanto páginas estão sendo relidas usa menos páginas (a tela desabilita o botão enquanto algo anda).

## Leitura funda, parte B: print da página e links (5 de outubro de 2026)

Os testes reais da parte A e da parte B foram autorizados pelo Tai ("pode rodar assim, sem problemas"). Medições e decisões em `docs/superpowers/specs/2026-10-05-leitura-funda-modelo-design.md`. Núcleo 1.6.0, Pesquisa 1.9.0.

- **Parte A medida em dados reais** ("curso de hof online", 12 páginas): releitura US$ 0,0299 (US$ 0,0025 por página, a estimativa era 0,004); modelo de página US$ 0,0597 (a estimativa era 0,06). O roteiro saiu com 11 seções, ângulos e diferenciais, e o próprio modelo avisou nas ressalvas que a busca trouxe páginas misturadas (cursos gratuitos, faculdades).
- **Parte B medida em 2 páginas reais** (Framer e Wix): com `htmlTransformer: none` o markdown traz WhatsApp (`api.whatsapp.com`, `wa.me`), `bit.ly`, redes e o endereço de outra landing, que o texto "limpo" de antes escondia; o print vem como JPEG de página inteira (1376 x 7 mil a 8 mil pixels, 470 a 600 KB), lido por visão de uma vez (US$ 0,0017 por página, "quase tudo" legível), sem fatiar. As duas páginas não têm preço (catálogos institucionais; a venda mora em outro endereço).
- **A varredura e a leitura funda agora usam Firefox, texto sem a limpeza do Readability e print** (`apify-google.ts`). O print é baixado com o token do Apify por uma função do núcleo que só aceita `https://api.apify.com/` (limite de 8 MB), guardado em `storage/paginas/<paginaId>.jpg`, e falha de download nunca falha a página. A descrição lê texto e imagem na mesma chamada quando há print (campos novos opcionais: mídia, contatos, o que ficou ilegível). O preço que a leitura achar entra nos filtros. Menu e rodapé do markdown são compactados antes de ir ao modelo (o banco guarda o texto inteiro, até 60 mil caracteres).
- **Defeito de custo achado e corrigido:** o Apify fecha a conta DEPOIS que a execução termina. O app registrava o custo cedo demais e ficou de 30% a 40% abaixo do real nas coletas de páginas (12 páginas: registrado 0,0299, cobrado 0,0400; varredura de 5 páginas: 0,0367 e 0,0485). `conferirCustosDoApify` (núcleo) lê o total de volta ao subir (últimas 24 horas) e a cada 5 minutos (execuções de 2 a 40 minutos atrás) e corrige o custo registrado.
- **Estimativas:** coleta US$ 0,008 por página (medido 0,0066 com Firefox e print, 0,0097 na varredura com uma página que falhou); descrição US$ 0,005 (texto e imagem, a confirmar); modelo US$ 0,06.
- **Limites:** páginas varridas antes desta versão ficam sem print (a leitura funda não as reabre para não cobrar a coleta de novo; para ter o print é preciso uma coleta nova); apagar ou repetir uma busca deixa o print órfão em `storage/paginas` (como as outras mídias); o markdown maior foi medido em miniatura, não em página real inteira.
- **Achado para o "Mapear um site":** uma página de catálogo (Framer, Wix) aponta a página de venda por link (`lp.facialacademy.com.br`, `bit.ly/cursosdalets`); seguir esse salto é a etapa seguinte.

## Funil: o mapa do funil dos concorrentes de uma palavra (5 de outubro de 2026)

Pedido do Tai ("agora crie o funil"): o módulo previsto desde 3 de outubro de 2026 como o terceiro da venda (Pesquisa, Criação e Funil). Desenho completo, com as correções da revisão, em `docs/superpowers/specs/2026-10-05-funil-design.md`. Módulo `funil` 1.0.0, Pesquisa 1.10.0, Criação 1.3.1, núcleo 1.7.0.

- **O que faz:** a pessoa digita uma palavra e o Funil monta, com o custo à vista, o caminho de cada concorrente (anúncio, página, chamada, redes) com prova (print, links, preço, anúncios no ar) e uma comparação dos padrões. Empilha as etapas da Pesquisa (busca no Google, varredura, leitura com print, anúncios da Meta por site sem a leitura por IA de cada um, síntese) numa máquina de estados (`funil_avancar`) que espera sem gastar tentativa da fila.
- **O que nunca faz:** comprar, preencher formulário, clicar em pagamento, abrir página de checkout, seguir link de página para página. Uma revisão independente achou que a lista menor de plataformas deixava um checkout (Greenn, Stripe, Mercado Pago...) virar "concorrente" e o Apify o abrir: agora a escolha usa a lista de checkouts do app inteira e uma trava independente recusa qualquer host de checkout antes de qualquer envio ao Apify.
- **Dinheiro:** a estimativa por etapa (5 concorrentes, tudo ligado, 10 anúncios cada: cerca de US$ 0,75; sem anúncios, cerca de US$ 0,17; a coleta de páginas tem piso de US$ 0,05 por execução porque o Apify cobra por uso do navegador), o teto de gasto (o maior entre 1,5 vez a estimativa e a estimativa mais US$ 0,30, conferido só antes de um passo pago), o limite diário a cada etapa, **um funil por vez por projeto** (índice único no banco), e cada passo pago reivindicado por UPDATE condicional na mesma transação que enfileira a tarefa (várias execuções ao mesmo tempo, queda no meio e cliques repetidos nunca pagam duas vezes; provado por mutação). `Continuar` revive a MESMA tarefa quando a execução do Apify já tinha começado, em vez de pagar uma nova. Cancelar também segura as tarefas da Pesquisa que ainda não começaram.
- **Refatoração da Pesquisa:** as ações das rotas viraram funções reutilizáveis (`criarBuscaGoogle`, `iniciarVarredura`, `iniciarLeitura`, `criarPedidoDeAnuncios`) e `pedidos.sem_leitura` (migração 0011) faz a coleta de anúncios pular a baixa de mídia e a leitura por IA.
- **Núcleo:** a fila agora recupera tarefas travadas a cada 5 minutos (antes só ao subir, e só depois de 15 minutos). O manifesto ganhou `dependeVersoes` (versão mínima do módulo de que se depende, conferida ao ligar o servidor, ao instalar e em `verificar`: o Funil exige a Pesquisa 1.10.0 e a Criação a Pesquisa 1.9.0), e o teste de instalação dos zips cobre o Funil (61 verificações).
- **Incidente de teste:** um teste novo ainda não simulava o Jev e, como a chave real do Jev existe no ambiente da máquina, chamou o Jev de verdade umas 4 vezes (cerca de US$ 0,0002). Os testes novos agora limpam as chaves do ambiente.
- **Quantos concorrentes (pedido do Tai, 5 de outubro de 2026): 3, 5, 8 ou 20.** Até 8 a busca traz 30 resultados; acima disso, 50 (o máximo da Pesquisa), porque 30 resultados não dão 20 negócios diferentes. "Até N": se a busca trouxer menos negócios, o funil mapeia os que existirem (a estimativa mostra o máximo e um aviso explica). A leitura das páginas vai em lotes de 15 dentro da mesma etapa (20 páginas viram 15 e 5), cada lote reivindicado de forma atômica, e a comparação final cobra US$ 0,003 a mais por funil acima de 8 (20 funis: US$ 0,096, **conta e não medição**: o modelo forte nunca foi chamado com 20). Estimativa com 10 anúncios cada: 3 concorrentes US$ 0,51; 5 US$ 0,75; 8 US$ 1,13; 20 US$ 2,74. Com 20, o funil passa do limite diário padrão de US$ 1: o app bloqueia e avisa até a pessoa subir o limite (em Custos).
- **Custo sempre no cifrão:** o formulário do funil mostra só "Custo estimado US$ ..." com o ícone de dinheiro, que abre a janela com cada etapa, o que ela cobre e o gasto de hoje (padrão do app inteiro desde o Lote 1; a lista por etapa solta na tela era um desvio).
- **Primeiro funil real (6 de outubro de 2026, pedido do Tai):** "curso de hof online", 3 concorrentes, 5 anúncios cada. Rodou de ponta a ponta em 5 min 30 s e custou **US$ 0,1297 contra 0,338 estimados** (a estimativa é teto: os anúncios que não vieram não foram cobrados). A busca no Google levou cerca de 3 minutos. **Os anúncios da Meta por site não acharam nada para os 3 concorrentes** (um site trouxe 10 anúncios de outras empresas e nenhum levou a ele; os outros dois voltaram vazios): o passo funciona sem quebrar, mas **não está provado que ele acha anúncios quando eles existem**; falta um teste com um site que se sabe que anuncia. Os 3 concorrentes escolhidos (uma plataforma de assinatura, uma escola pequena com Hotmart e um curso gratuito) não eram comparáveis entre si: a síntese avisou disso e o resultado depende de a busca trazer negócios do mesmo tipo.
- **Defeito achado e corrigido nesse teste:** a lista de funis mostrava o gasto somando tudo o que o projeto gastou antes do funil (US$ 0,98 em vez de 0,13) e "0 concorrentes". Era uma subconsulta em que o Drizzle escreve a coluna da tabela de fora sem o nome da tabela, e ela passa a apontar para a de dentro. A tela de detalhe estava certa. Agora a lista usa o mesmo cálculo do detalhe, com teste que só falha sem a correção.
- **Medida do gasto:** o gasto do funil é a janela de tempo do projeto (inclui qualquer outra coisa que o app gaste nesse período, por isso um funil por vez).
- **Fora desta versão:** ler a página de checkout, seguir o salto da página de catálogo até a landing de venda, analisar perfis orgânicos, anúncios do Google e funil a partir de um site em vez de palavra.

## Funil pelos anúncios: começar por quem está pagando (6 de outubro de 2026)

Desenho em `docs/superpowers/specs/2026-10-06-funil-pelos-anuncios-design.md` (com o contrato entre servidor e tela). Funil 1.1.0 e Pesquisa 1.11.0. O primeiro funil real (Google, posições 3 a 5) trouxe uma plataforma de assinatura, uma escola pequena e um curso gratuito, e a busca de anúncios por domínio voltou vazia para os três. O Tai pediu para começar pelos anúncios.

- **Dois modos.** `anuncios` (o padrão da tela) e `google` (o funil de antes, sem mudar). A API assume `google` quando o corpo não manda o modo, para não quebrar quem já a usa; a tela sempre manda.
- **Como o ranking pensa (ideia do Tai: "muito criativo só vale com tempo").** Criativo-dias é a soma, sobre os criativos distintos ativos de um anunciante, dos dias no ar de cada um, com teto de 365 por criativo. Criativo distinto é o `grupoId` (cópias para outros públicos contam uma vez). Desempate por criativos sustentados (90 dias ou mais) e depois por criativos ativos. Cópias contam só as extras. A tela mostra a distribuição por idade (até 30, 31 a 90, 91 a 180, 181 a 365 e mais de 1 ano), não só o número. **É indício:** ninguém vê quanto o anunciante gasta nem vende.
- **Duas fases e uma pausa.** Fase 1 (paga ao criar): um pedido de anúncios da Meta pela palavra (1 a 3 palavras, padrão 100 anúncios, US$ 0,0058 cada). Depois o funil PARA em `aguardando`, mostra o ranking com os N primeiros marcados, e a pessoa desmarca quem não é concorrente. Fase 2 (paga ao confirmar): varredura e leitura das páginas de entrada, cruzamento com o Google e comparação. A Fase 2 é conferida contra o limite do dia ao confirmar (a rota `GET /funis/:id/fase2` dá o valor para os marcados). Cancelar vale na pausa, e o gasto de outra atividade do projeto durante a pausa nunca conta contra o funil.
- **A entrada do funil vem do destino dos anúncios,** não da posição no Google: o destino usado por mais criativos ativos, sem parâmetros de rastreio. WhatsApp e checkout de entrada são só REGISTRADOS (a tela mostra texto, nunca link, e a varredura nunca os abre).
- **Cruzamento com o Google** (opção, padrão ligada): uma busca da PRIMEIRA palavra, só para marcar quem aparece nos anúncios pagos e nos resultados. Não escolhe nem tira ninguém. Se a busca falhar, a etapa é pulada, o funil segue e a comparação avisa.
- **Defeitos que a revisão independente (opus) achou antes de ir ao ar, todos corrigidos com teste:** (1) link encurtado (abre.ai, bit.ly, hotm.art) e checkout em domínio próprio (`pay.marca.com.br`, `/checkout`, `pref_id`) chegavam ao Apify como página; hoje encurtador é descartado e checkout é só registrado, pela mesma função (`destino.ts`) no ranking, na trava da varredura e na escolha do modo Google; (2) anunciantes diferentes na mesma plataforma (Typeform, link na bio, Mercado Pago) eram juntados num só e passavam à frente de um negócio real: só junta quando a entrada tem marca própria; (3) termo longo passava na criação, pagava a Fase 1 e o Confirmar dava 400 para sempre: o termo é conferido antes de pagar; (4) Continuar depois de erro com execução já paga do Apify pagava a coleta de novo; (5) falha do cruzamento derrubava o funil depois da Fase 2 paga; (6) cópias contava o próprio criativo; (7) cancelar na pausa somava ao funil o gasto de outra atividade. Na tela: checkout e WhatsApp de entrada eram link clicável; o formulário travava pelo total e não pela Fase 1; o custo da Fase 2 não mudava ao desmarcar; o botão pago ficava ativo antes do custo aparecer.
- **O que NÃO foi provado.** O ranking nunca foi comparado com dados reais da Biblioteca de Anúncios (o teste real é do Tai autorizar, cerca de US$ 0,75). A busca por palavra só acha anúncio que tem a palavra, e 100 anúncios podem mostrar só parte dos criativos de cada anunciante. Contar tudo de cada anunciante pela página dele (`view_all_page_id`) ficou fora: o ator do Apify nunca foi testado com esse endereço.
- **Aviso sobre os testes.** Os testes de gasto do funil (`maquina.integracao`, `rotas.integracao`) comparam datas do banco com datas do computador. O relógio da máquina Docker anda uns 20 a 30 ms à frente, e sob carga alta alguns desses testes falham de vez em quando (acontece também no código de antes desta mudança). Rodar de novo resolve; a correção de fundo é usar a hora do banco em todos os limites de janela.

## Meu gosto: o histórico do Instagram vira o retrato do que a pessoa consome (6 de outubro de 2026)

Módulo novo `gosto` (depende da Pesquisa). Desenho em `docs/superpowers/specs/2026-10-06-meu-gosto-design.md`. Pedido do Tai: subir o arquivo "Suas atividades" do Instagram e
analisar o que ele curte e salva, com o mesmo olhar da análise do orgânico.

- **Decisões do Tai:** não dá para saber só pelo conteúdo quem é interesse e quem é relação, então o app **sugere** e a pessoa aprova ou reprova; a lista agrupa por conta e ordena
  por seguidores (conta grande tem menos chance de ser próxima), mostrando seguidores e quantas interações houve; o uso é o histórico dele e o de cada cliente (o cliente exporta e o zip
  sobe no projeto do cliente).
- **O que o arquivo traz:** link, legenda completa, nome e @ do dono e hashtags de cada interação; não traz o vídeo, o tempo assistido, quem a pessoa segue nem o número de seguidores.
  Os textos vêm com a acentuação quebrada (UTF-8 lido como Latin-1), e o importador conserta só quando reconhece a assinatura do defeito.
- **Seguidores** vêm do Apify (US$ 0,0026 por conta, em lotes de 50) e a **classificação** do conteúdo vem do Jev (uma chamada por item, só a legenda, com as menções trocadas por `@conta`).
  Os dois só rodam no clique, com o custo no cifrão. Importar, ordenar e marcar contas é grátis.
- **Privacidade:** o zip não é guardado; o texto dos comentários da pessoa nunca é guardado (a chave do comentário não deriva do texto); "Apagar meus dados" remove tudo do projeto.
- **Medido com o arquivo do Tai (cópia do banco, sem gasto):** 1.025 itens e 454 contas (1.031 linhas menos 6 repetições contadas uma vez; 1 comentário sem dono ignorado), igual à contagem feita à parte.
- **Revisão independente (opus), servidor e tela:** o servidor teve 1 defeito alto (a classificação podia pagar o Jev duas vezes pelo mesmo item quando o carimbo de 20 minutos vencia com a tarefa ainda na fila), 5 médios
  (conta marcada como "não encontrada" por falha passageira do Apify, deadlock entre reimportar e classificar, zip hostil travando o servidor, custo do Apify sem registro quando a espera falha, formato antigo
  recusado sem explicar) e baixos; a tela teve 6 médios e 13 baixos. Tudo corrigido com teste que falha sem a correção.
- **Ainda não visto ao vivo:** o resultado real do ator `instagram-profile-scraper` em lote (campos `followersCount`, `isBusinessAccount`, `verified`, `private` e o formato de erro), a cobrança real do Jev por item,
  os rótulos em inglês e espanhol da exportação do Instagram (só o português está conferido), e os limites da sugestão (nunca calibrados com seguidores reais).
- **Fora desta versão:** resumo escrito pelo modelo forte; ler o vídeo ou a imagem dos salvos; botão "Acompanhar em Redes sociais" (cria coleta paga); alimentar o Lead ideal; formato antigo de exportação.
- **Teste de banco:** o teste de integração usa um banco só de teste; sujeira deixada por experiências de mutação num banco compartilhado fez 5 testes falharem. Em banco novo a suíte inteira passa (66 arquivos, 1.206 testes).

## Funil por pessoa ou empresa (7 de outubro de 2026)

Desenho em `docs/superpowers/specs/2026-10-07-funil-por-pessoa-design.md`. Funil 1.2.0 e Pesquisa 1.15.0 (as versões 1.12.0 a 1.14.0 foram da outra janela, "Meu gosto"; o funil por pessoa, que depende de tipo de pedido novo, ficou com a 1.15.0). Dois funis por palavra ("agência de marketing digital, tráfego pago") trouxeram quase só quem não era concorrente: a Biblioteca de Anúncios não ordena por quem investe e o app via 1 anúncio por anunciante. O Tai pediu o funil completo de UMA pessoa ou empresa, a começar pela V4.

- **Provado antes de construir:** o Apify aceita buscar anúncios por página (`view_all_page_id`). Teste de US$ 0,058: 10 anúncios da página "Pedro Sobral - CST", todos dela, todos ativos, todos levando à mesma página de cadastro.
- **Como funciona:** a pessoa escolhe a página (dos favoritos, ou colando o número ou o link da Biblioteca); o app puxa os anúncios ativos (padrão 50) e agrupa pelo destino de cada um, sem rastreio: cada destino é uma oferta, ordenada por criativo-dias, com o micro-desenho de quais anúncios levam para onde e uma amostra de anúncios com link. A pessoa marca as ofertas, o app lê as páginas (inclusive o que há no formulário, só lendo) e escreve o resumo executivo: lead, argumentos, quebras de objeção, estruturas de anúncio e de página, caminho. Reaproveita a máquina do modo `anuncios` (pausa, Fase 1 e Fase 2, reivindicações, retomada e cancelamento), então as travas de dinheiro são as mesmas. WhatsApp, checkout e encurtador só são registrados.
- **O que ficou para uma segunda etapa (corte pedido pelo Tai para gastar menos):** consultar o Google Ads Transparency pelos domínios (o ator `scrapesage~google-ads-transparency-scraper` aceita `domains` e devolve os anúncios, com há quantos dias rodam, mas só casa por domínio e **nunca rodou aqui**) e "Procurar pelo nome" (achar a página pelo nome).
- **Não provado ao vivo:** o ranking por oferta e o resumo nunca rodaram com dados reais; o teste real com a V4 custa cerca de US$ 0,45 (teto).
- **Desempate:** passou a ser o criativo mais antigo antes do nome, nos dois modos (nos testes por palavra o empate caía em ordem alfabética).
- **Como se construiu:** núcleo primeiro, sem revisores caros e sem provas repetidas do que já estava provado, por pedido do Tai (cota semanal em 80%). Testes: servidor 1.544, tela 749.

## Funil por pessoa: estudar os anúncios com a máquina que já existe (7 de outubro de 2026)

O Tai testou o funil por pessoa com a V4 e achou superficial: os anúncios só entravam como contagem, sem capa nem análise, e "tudo era criado do zero" em vez de usar as mecânicas existentes. Funil 1.3.0 e Pesquisa 1.16.0.

- **Causa:** o funil coleta os anúncios como `sem_leitura` (para não pagar a leitura de cada um) e mostrava um mostrador próprio. Isso pulava toda a análise da página Anúncios (baixar a mídia, ler imagem e vídeo por IA, classificar pelo Jev).
- **O conserto liga o funil à análise que já existe, sem criar outra:** a ação `iniciarLeituraDeAnuncios` (Pesquisa) pega os anúncios já guardados (`sem_leitor`), relê do Apify, sem pagar, os endereços da mídia da coleta (os links duram dias; testado: 8 de 8 válidos 3 horas depois), reivindica cada anúncio de `sem_leitor` para `pendente` e enfileira as mesmas tarefas `baixar_midia`, `ler_publicacao` e `classificar_publicacao`. Idempotente: chamar de novo, ou duas ao mesmo tempo, não relê nada.
- **No funil:** a etapa `lendo` do modo `pessoa` estuda, depois de ler as páginas, até 6 anúncios por oferta (3, 6 ou 10), os mais antigos primeiro; o que não baixou fica `falhou` e não para o funil. Funil já pronto ganha o botão "Estudar os anúncios" (`POST /funis/:id/estudar-anuncios`), que reabre na leitura e refaz o resumo com o que foi lido; só gasta o estudo e o resumo (a V4 gastou US$ 0,034 de leitura e US$ 0,057 de resumo para 13 anúncios, abaixo da estimativa de teto de US$ 0,18). O resumo executivo recebe, por anúncio, o gancho, a fala, o texto na tela, o visual e os rótulos.
- **Tela:** as ofertas deixam de ser colunas compridas: são cartões pequenos no padrão do site; cada um abre uma ficha com os mesmos cartões e a mesma ficha de anúncio da página Anúncios (capa, nota, dias no ar, variações) e, embaixo, a página e o caminho.
- **Ainda não feito (pedido, mas cortado por custo de tokens):** "Procurar pelo nome". Os anúncios do Google viraram a seção seguinte.

## Funil por pessoa: os anúncios do Google por domínio (8 de outubro de 2026)

O Tai pediu os anúncios do Google no funil por pessoa ("sim" ao custo de cerca de US$ 0,04 por domínio). Funil 1.4.0, sem migração de banco.

- **O que é:** o Transparency Center do Google, pelo ator `scrapesage~google-ads-transparency-scraper` do Apify (US$ 0,002 por anúncio, entrada `domains`, `region` BR, `maxAdsPerSearch` 20, detalhes desligados). Os campos foram conferidos de graça no cadastro público do ator antes de escrever o código. A primeira execução real ainda não foi feita.
- **Limite honesto:** a consulta é por DOMÍNIO, não por página. O Google devolve os anúncios de todas as contas que apontam para o domínio, de qualquer página dele, e o ator não devolve o texto do anúncio, só quem anuncia, o formato e as datas. A tela e o resumo dizem isso, e o número vai até 20 por domínio.
- **Quem entra:** o domínio registrável (`lp.marca.com.br` vira `marca.com.br`) de uma oferta cuja entrada é página de marca própria. WhatsApp, checkout, link encurtado, formulário e marketplace de terceiros ficam de fora, e nenhum endereço de anúncio ou do Google é aberto. Duas ofertas do mesmo domínio dividem uma consulta.
- **Como entra no funil:** nova etapa `cruzando` entre a leitura das páginas e o resumo, ligada pela opção `cruzarComGoogle`. No modo pessoa só `true` liga; funil criado antes não a tem. O formulário abre com ela ligada e o custo no cifrão (até US$ 0,04 por oferta no teto da estimativa, só pelos domínios com página na confirmação).
- **Pagar uma vez:** o passo reivindica a consulta gravando o id dela em `busca_cruzamento_id` (neste modo a coluna é só a marca de que a consulta foi pedida) no mesmo UPDATE condicional que enfileira a tarefa `consultar_transparencia`. O `runId` do Apify fica na carga antes da espera, o custo entra uma vez em Custos (`transparencia:<runId>`), e o teto do Apify é uma vez e meia a conta (mínimo US$ 0,05).
- **Falha nunca derruba:** se o Apify falha, cada domínio fica `falhou` (não consultado, nunca "sem anúncios"), a etapa conta como pulada e o resumo avisa. Erro que não passa sozinho para a tarefa e o funil mostra o motivo; o Continuar retoma a mesma execução, sem pagar outra. Cancelar antes de a consulta começar tira a tarefa da fila.
- **Funil já pronto:** o botão "Buscar anúncios do Google" (`POST /funis/:id/consultar-google`) reabre o funil na etapa do Google, paga só os domínios sem resposta (os que falharam podem ser pedidos de novo) e refaz o resumo. O detalhe do funil traz `google: { dominios, custoUsd }`.
- **Tela:** o cartão da oferta ganha um chip (anúncios no Google, ou "nenhum anúncio", ou "não consultado"); a ficha mostra quantos, há quanto tempo o mais antigo aparece, quem anuncia, o aviso do domínio e um link para o Transparency Center; "Copiar mapa" leva a mesma linha.
- **Primeira execução real (8 de outubro de 2026, funil V4 do Tai, com o OK dele):** 1 domínio (`v4company.com`), 20 anúncios (8 de texto, 9 de vídeo, 3 de imagem, o mais antigo há 927 dias, todos da conta V4 COMPANY S.A.), US$ 0,0400 exatos de consulta e US$ 0,053 do resumo refeito. A resposta bateu com o formato esperado e o resumo passou a citar que o Google vale para o domínio inteiro. Com 3 ofertas no mesmo domínio, as 3 mostram o mesmo número: é o limite da consulta por domínio, dito na ficha.
- **Ainda não feito:** "Procurar pelo nome".

## Pendências

- Manifesto com versão mínima de um módulo do qual se depende (hoje só o núcleo é conferido; Criação 1.2.0 exige Pesquisa 1.4.0).
- Criar a chave do izi com permissão de gerar, colar o endereço e a chave em Configurações e fazer a primeira geração real (1 imagem no nível Rápido, 5 créditos).
- Teste real que falta: uma busca pela palavra no Google (cerca de US$ 0,03 a busca, mais a leitura de 5 páginas), um pedido por site, TikTok, Facebook e YouTube, e 1 imagem clonada. Anúncios por palavra já foi feito em 4 de outubro de 2026.

- Gerar o criativo clonado pelo izi (próxima etapa de produto).
- Conferir se o Gemini pega texto pequeno na tela, como avisos de data e preço.
- Conferir a nota com perfis maiores (hoje só um perfil de teste com 6 publicações).
- Conferir se o Gemini pega texto pequeno na tela, como avisos de data e preço.
- Escolher a licença do código aberto.
- Escolher o nome definitivo (hoje "Clonador" é provisório).
