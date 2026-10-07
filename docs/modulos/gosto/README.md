# Módulo Meu gosto

Transforma o histórico do Instagram de uma pessoa no retrato do que ela consome: quais formatos, temas, aberturas e hashtags a atraem e quais contas mais pesam. Quem interage com um conteúdo é porque ele chamou atenção, então o retrato mostra o que atrai essa pessoa. Serve ao histórico do dono do app e ao de cada cliente (cada projeto guarda o seu).

O limite está dito na tela: o que a pessoa consome não é o que o público dos clientes dela consome. O retrato serve a quem quer atrair gente parecida com ela.

## Como exportar do Instagram

1. Instagram, Central de Contas, Suas informações e permissões, Exportar suas informações.
2. Exportar para o dispositivo, e escolher só "Suas atividades no Instagram".
3. Formato JSON (não HTML) e período inteiro.
4. Baixar o `.zip` quando o Instagram avisar que ficou pronto, e soltá-lo na tela Meu gosto sem abrir.

O arquivo do Instagram traz curtidas, salvos, stories curtidos, reels e posts vistos e comentários. Não traz o vídeo nem a imagem, o tempo assistido, quem a pessoa segue nem o número de seguidores de cada conta. Os rótulos do arquivo seguem o idioma da conta que exportou: o português foi conferido em 6 de outubro de 2026, e o inglês e o espanhol são os mais prováveis, ainda não conferidos ao vivo (quando nenhum rótulo casa, o importador usa a forma do arquivo). Exportações num formato antigo do Instagram (itens com `string_list_data`) não são lidas: o app pede uma exportação nova em JSON.

### O que a importação conta

- **Cada publicação conta uma vez por tipo de interação.** A chave de um item é o tipo (curtida, salvo, story curtido, visto, post visto, vídeo assistido, comentário) mais o link. A mesma publicação curtida duas vezes, ou vista três, vira um item só, com a data mais recente, e a repetição aparece em "ignorados" (por exemplo "6 interações repetidas"). A mesma publicação curtida e salva são dois itens.
- **O total esperado do arquivo do Tai é 1.025 itens e 454 contas** (1.031 linhas menos 6 repetições), contado em 6 de outubro de 2026.
- Um comentário só entra se o arquivo diz de quem é a publicação; sem dono, vai para "ignorados". A chave do comentário é o instante e a conta dona (`comentario:<segundo>:<@>:<k>`, com `k` para vários comentários no mesmo segundo); nada nela vem do texto.
- Reimportar é seguro: nada duplica, a decisão da pessoa, os seguidores lidos e a classificação ficam, e uma publicação que mudou de dono passa para a conta nova (a conta que ficou sem nenhum item e sem decisão some).
- Limites de uma importação: 150 MB o `.zip`, 25 MB cada JSON de dentro (100 MB somados), 100.000 interações e 20.000 contas. Passou, o app diz o motivo e pede um período menor.

## Acompanhar

Cada conta da lista tem um botão para ser mandada a **Redes sociais** e a **Pessoas e negócios** (o ícone de pessoa com um mais, ao lado da decisão), e a barra da aba Contas tem **Acompanhar as N de Interesse**, que manda de uma vez todas as contas de Interesse que ainda não são acompanhadas (N vem do resumo do servidor, e a confirmação aparece na própria tela). A conta já acompanhada mostra o selo **Acompanhando**, que leva à etiqueta dela em Pessoas e negócios. Quem acompanha uma conta aqui pode vê-la em Redes sociais e pedir a coleta de lá, com o custo à vista.

- **O que nasce.** Um acompanhado e um perfil do Instagram com o mesmo @, no projeto atual: o que a Pesquisa faz ao adicionar uma conta, mas sem enfileirar a coleta. O acompanhado leva o nome de exibição do Instagram (o nome da conta no Meu gosto) e, se o arquivo não o trouxe, o @. Nome igual ao de uma etiqueta que já existe (um anunciante, por exemplo) junta as duas.
- **Etiqueta.** Depois de gravar, o módulo pede UMA sincronização das etiquetas da Pesquisa: o acompanhado ganha uma etiqueta favorita em Pessoas e negócios, ou entra na de mesmo nome.
- **Não coleta nada e quase não gasta.** Nenhuma tarefa de coleta entra na fila e nenhum serviço pago é chamado. Para trazer as publicações de cada um, use Atualizar em Redes sociais, que mostra o custo antes. A única tarefa que nasce é a que a própria Pesquisa cria para cada etiqueta nova: dizer se ela é de uma pessoa ou de um negócio, lendo só o nome, numa consulta ao modelo de texto por lote de até 40 etiquetas (estimativa de cerca de US$ 0,0002 por lote, medida na Pesquisa), e só quando há chave do OpenRouter.
- **Idempotente.** Quem já é acompanhado conta como `jaAcompanhados` e nada muda. Perfil que já existe em Redes sociais sem acompanhado ganha um acompanhado novo, sem perfil duplicado. O @ se compara sem diferenciar maiúsculas.
- **Nada novo no banco do módulo.** A ligação é lida da Pesquisa a cada leitura (o perfil do Instagram com o mesmo @, no mesmo projeto, ligado a um acompanhado). Por isso a conta que a pessoa acompanhou por outro caminho também aparece como acompanhada aqui, e apagar os dados do Meu gosto não apaga o que já foi para Redes sociais.
- **Isolamento.** Toda junção filtra o projeto, nas duas pontas: o mesmo @ acompanhado em outro projeto não conta, e ids de outro projeto são ignorados (sem erro e sem vazar).
- **Limite.** Até 500 contas por chamada. Passando disso, as de mais pontos vão primeiro e a resposta diz quantas ficaram (`restantes`) para uma nova rodada.

`POST /api/gosto/contas/acompanhar`, com o corpo `{ "ids": ["<id da conta>", ...] }` (de 1 a 500 contas, de qualquer classe) ou `{ "classe": "interesse" }` (as de Interesse que ainda não são acompanhadas, as de mais pontos primeiro, até 500). Responde `{ criados, jaAcompanhados, restantes }`. Corpo inválido é 400 em português. Também vieram à conta (`GET /api/gosto/contas`) os campos `acompanhadoId` e `etiquetaId` (nulos quando a conta não é acompanhada) e ao resumo de `GET /api/gosto/estado` os números `acompanhadas` e `interesseSemAcompanhar`.

## Ver os conteúdos

Quando a lista mostra "Thaisa Valdez, 3 reels vistos" e a pessoa não lembra quem é, o botão **Ver os conteúdos** (o ícone de lista com vídeo, à esquerda dos três botões de decisão) abre um painel lateral com o que ela viu, curtiu, salvou e comentou dessa conta. Serve para lembrar quem é e decidir se o conteúdo é bom.

- **É grátis.** O painel lê só o que a importação já guardou (tipo, formato, link, data, legenda, hashtags e a classificação, quando existe). Não chama Apify, Jev nem outro serviço, não cria tarefa na fila e não grava custo. A consulta só sai quando o painel abre.
- **O que aparece.** No cabeçalho: iniciais, nome, @ com link para o Instagram, seguidores e as três decisões (Interesse, Relação e Ignorar). Abaixo, chips com a contagem de cada tipo ("2 salvos", "5 curtidas", "3 reels vistos"). Em cada item: o que a pessoa fez (Salvou, Curtiu, Viu, Viu o vídeo), o formato (Reel ou Post), a data, a legenda (os primeiros 280 caracteres, com "ver mais"; sem legenda, o painel diz "sem legenda"), até 6 hashtags, a natureza e o tema quando o Jev já classificou o item (e não ficou em dúvida) e o link **Ver no Instagram**.
- **Ordem.** Salvos, comentários, curtidas, vídeos assistidos, posts vistos, reels vistos e stories curtidos. Dentro de cada tipo, o mais recente primeiro. A lista traz até 200 itens: com mais que isso, o painel avisa "Mostrando 200 de N".
- **O que não aparece.** Stories curtidos e comentários entram só na contagem. O link de um story some em 24 horas, e o texto de um comentário nunca é guardado. O painel diz quantos são ("79 stories curtidos e 3 comentários: o app não guarda o conteúdo deles"), e uma conta que só tem esses dois tipos mostra "Esta conta só tem stories curtidos". Também não há capa, vídeo nem imagem: o arquivo do Instagram não os traz, e o painel não busca nada fora do app.
- **Decidir depois de ver.** O cabeçalho repete os três botões de decisão, com o mesmo controle e a mesma gravação da linha (a decisão aparece na hora e as chamadas da mesma conta seguem em fila). A linha e o painel mostram sempre a mesma decisão.
- **Teclado e celular.** O foco vai para o painel ao abrir e volta ao botão da linha ao fechar. Esc e o X fecham. No celular o painel ocupa a largura toda, e os botões têm 44 px.
- **Isolamento.** A conta e cada item levam o projeto na consulta: uma conta de outro projeto responde 404, como um id que não existe, e um item de outro projeto nunca entra na lista nem na contagem.

`GET /api/gosto/contas/:id/itens` responde `{ conta: { id, usuario, nome, seguidores }, itens, total, porTipo, semConteudo }`. `itens` é a lista de até 200 (cada um com `id`, `tipo`, `formato`, `url`, `interagiuEm`, `legenda`, `hashtags`, `natureza` e `tema`; `url` é nula num story visto), `total` é quantos itens com conteúdo a conta tem, `porTipo` é a contagem de todos os itens da conta e `semConteudo` soma stories curtidos e comentários. Id que não é um uuid é 400 em português, e conta de outro projeto ou inexistente é 404 ("Conta não encontrada.").

## Chaves e custos

Importar e ordenar as contas é grátis e não precisa de chave. Os dois passos pagos são opcionais, mostram o custo no ícone do cifrão antes e só rodam no clique, respeitando o limite de gasto do dia.

| Passo | Chave | Custo estimado |
|---|---|---|
| Ler seguidores (lotes de até 50 contas) | Apify | US$ 0,0026 por conta: cerca de US$ 0,36 para 139 contas e US$ 1,18 para 453 |
| Classificar o conteúdo (uma consulta por publicação com legenda) | Jev | cerca de US$ 0,00015 por item (medido em 7 de outubro de 2026: US$ 0,0943 para 799 itens, ou US$ 0,00012 cada) |

Acompanhar não pede chave e quase não gasta: só os centavos da IA que diz se cada etiqueta nova é de uma pessoa ou de um negócio (veja a seção acima).

Todo valor é estimativa até ser medido ao vivo: o Apify cobra por perfil lido, e o Jev cobra por token, então o custo do Jev muda com o tamanho da legenda. O custo de cada execução fica registrado como `apify` / `coletar:<execução>` e `jev` / `classificar_gosto`; o do Apify nasce junto com a execução (com a estimativa do lote, para não se perder se a espera falhar) e a conferência de custos do núcleo o corrige depois com o total que ele fechou. Um segundo clique logo depois não paga de novo: item com tarefa na fila ou rodando não é pedido outra vez, e duas tarefas do mesmo item nunca chamam o Jev juntas.

Uma conta só vira "não encontrada" quando a execução do Apify terminou bem, trouxe ao menos um perfil, não trouxe linha de erro sem dono e gastou claramente menos que o teto de gasto dela. Em qualquer dúvida (execução parada no teto, falha passageira do ator, resultado vazio) a conta continua sem leitura e um novo pedido a tenta de novo.

## Privacidade

- O `.zip` nunca é guardado: o servidor lê só os JSONs de atividade e descarta o resto.
- Ficam apenas links, legendas, hashtags, @ e nomes de contas públicas, datas e tipos de interação.
- O texto dos comentários da pessoa NÃO é guardado, só que ela comentou, em qual conta e quando.
- O Jev recebe só a legenda (até 1.500 caracteres, com cada menção `@alguém` trocada por `@conta`) e o formato: nunca o @ ou o nome da conta dona, o número de seguidores nem a data.
- "Apagar meus dados" remove tudo do projeto.

## Como decide

A sugestão de "Interesse" ou "Relação" soma sinais de proximidade (poucos seguidores, curtir os stories, comentar, conteúdo pessoal) e de distância (conta verificada ou de negócio, muitos seguidores, salvar conteúdo). Ela mostra os motivos (só os que apontam para o que foi sugerido), nunca decide: a decisão da pessoa não é sobrescrita pela reimportação nem por uma sugestão nova. Os limites estão nomeados em `apps/server/src/modulos/gosto/sugestao.ts`, para ajustar com dados reais. O retrato (`GET /api/gosto/analise`) usa as contas que não são Relação nem Ignoradas. Itens que o Jev classificou como "incerto" não entram na porcentagem de conteúdo pessoal nem nos limiares de conteúdo pessoal e profissional.

A própria conta da pessoa pode aparecer na lista (ela vê o próprio perfil e curte os próprios posts): basta marcar "Ignorar".

## Para quem mexe no código

- Servidor: `apps/server/src/modulos/gosto/` (importação em `zip.ts` e `importar.ts`, regras em `pontos.ts`, `sugestao.ts` e `analise.ts`, a ligação com a Pesquisa em `ligacao.ts` (regras) e `acompanhar.ts` (escrita), o painel Ver os conteúdos em `itens-da-conta.ts` (regras) e `itensDaConta` em `dados.ts` (consulta), rotas em `routes/gosto.ts`, tarefas em `jobs/`). O desenho completo está em `docs/superpowers/specs/2026-10-06-meu-gosto-design.md`.
- Os testes usam uma exportação inventada (`fixture.ts`) com a acentuação quebrada de propósito, e nunca chamam o Apify nem o Jev. Os de integração pedem um banco só de teste: veja o cabeçalho de `apps/server/src/testes/ajuda-integracao.ts`.
- O módulo só importa a Pesquisa (`depende`: as tabelas `acompanhados` e `perfis`, `redeDe` e `sincronizarEtiquetas`), nunca edita o núcleo nem a Pesquisa, e todo texto que a pessoa lê passa por `t("gosto.chave")` nos dicionários `i18n/{pt,en,es}.ts`.
- As tabelas nascem em `migracoes/NNNN_nome.sql`. Nunca edite uma migração já aplicada: crie a próxima.

## Passos para entregar

1. `pnpm typecheck && pnpm test`
2. Suba a versão em `modulos/gosto.json`.
3. `pnpm modulo empacotar gosto` gera o zip em `pacotes/`, a lista de arquivos do módulo (`modulos/arquivos/gosto.json`) e o guia de instalação em três idiomas (`INSTALAR.md`, `INSTALL.md` e `INSTALAR.es.md`). Rode por último, depois de a tela e o servidor estarem prontos, porque a lista guarda a impressão digital de cada arquivo.
4. `pnpm pacotes:testar` instala os zips do zero numa pasta vazia e confere tudo.
