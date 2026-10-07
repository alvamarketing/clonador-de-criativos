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

## Chaves e custos

Importar e ordenar as contas é grátis e não precisa de chave. Os dois passos pagos são opcionais, mostram o custo no ícone do cifrão antes e só rodam no clique, respeitando o limite de gasto do dia.

| Passo | Chave | Custo estimado |
|---|---|---|
| Ler seguidores (lotes de até 50 contas) | Apify | US$ 0,0026 por conta: cerca de US$ 0,36 para 139 contas e US$ 1,18 para 453 |
| Classificar o conteúdo (uma consulta por publicação com legenda) | Jev | cerca de US$ 0,0003 por item: perto de US$ 0,30 para 995 itens |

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

- Servidor: `apps/server/src/modulos/gosto/` (importação em `zip.ts` e `importar.ts`, regras em `pontos.ts`, `sugestao.ts` e `analise.ts`, rotas em `routes/gosto.ts`, tarefas em `jobs/`). O desenho completo está em `docs/superpowers/specs/2026-10-06-meu-gosto-design.md`.
- Os testes usam uma exportação inventada (`fixture.ts`) com a acentuação quebrada de propósito, e nunca chamam o Apify nem o Jev. Os de integração pedem um banco só de teste: veja o cabeçalho de `apps/server/src/testes/ajuda-integracao.ts`.
- O módulo só importa a Pesquisa (`depende`), nunca edita o núcleo, e todo texto que a pessoa lê passa por `t("gosto.chave")` nos dicionários `i18n/{pt,en,es}.ts`.
- As tabelas nascem em `migracoes/NNNN_nome.sql`. Nunca edite uma migração já aplicada: crie a próxima.

## Passos para entregar

1. `pnpm typecheck && pnpm test`
2. Suba a versão em `modulos/gosto.json`.
3. `pnpm modulo empacotar gosto` gera o zip em `pacotes/`, a lista de arquivos do módulo (`modulos/arquivos/gosto.json`) e o guia de instalação em três idiomas (`INSTALAR.md`, `INSTALL.md` e `INSTALAR.es.md`). Rode por último, depois de a tela e o servidor estarem prontos, porque a lista guarda a impressão digital de cada arquivo.
4. `pnpm pacotes:testar` instala os zips do zero numa pasta vazia e confere tudo.
