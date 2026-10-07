# Funil pelos anúncios: começar por quem está pagando

Data: 6 de outubro de 2026. Pedido do Tai em 6 de outubro de 2026, depois de ler o primeiro funil real. Estado: **desenho aguardando OK; nada construído**. Muda o módulo `funil` (de 1.0.0 para 1.1.0) e acrescenta uma ação reutilizável na Pesquisa.

## Por que mudar (fatos do primeiro funil real, 6 de outubro de 2026)

- O funil partiu do Google ("curso de hof online") e pegou as posições 3, 4 e 5: uma plataforma de assinatura, uma escola pequena e um curso gratuito. Só um dos três era concorrente de verdade. A classificação marcou os três como `venda_direta`, inclusive o curso gratuito.
- Posição no Google não mostra quem investe. Quem anuncia por meses está pagando e voltando dinheiro.
- A busca de anúncios digitou o domínio do concorrente como palavra na Biblioteca de Anúncios e filtrou pelo destino. Voltou vazia para os três. Esse método só acha anúncio que escreve o endereço no texto. "Zero anúncios" não prova que o concorrente não anuncia.

## A ideia

O funil começa pelos **anúncios da Meta que a palavra encontra**, agrupa por anunciante e mapeia o caminho de quem **sustenta mais criativos por mais tempo**. A página de cada concorrente vem do **link de destino dos anúncios dele**, não da posição no Google. O Google vira uma segunda fonte, só para cruzar.

## Como ranquear: criativo-dias

"Muito criativo é gasto, e gasto só vale com tempo" (Tai). A métrica é a soma, sobre os **criativos distintos ativos** do anunciante, dos dias que cada um está no ar.

- Criativo distinto = `grupoId` do anúncio (cópias do mesmo criativo para públicos diferentes contam uma vez; o número de cópias aparece à parte, como sinal de que um criativo vencedor está sendo escalado). Sem `grupoId`, vale o `externoId`.
- Dias no ar = `diasNoAr` (já existe), com teto de 365 por criativo, para um anúncio esquecido não dominar a conta.
- Exemplo: 12 criativos há 30 dias somam 360 criativo-dias; 12 criativos há 180 dias somam 2.160. O segundo anunciante vem muito antes.
- A tela mostra a distribuição, não só o número: criativos ativos até 30 dias, de 31 a 90, de 91 a 180, de 181 a 365 e acima de 1 ano, mais a idade do mais antigo e quantos têm 90 dias ou mais ("sustentados").
- Desempate: mais criativos sustentados, depois mais criativos ativos.
- O ranking é **indício**: ninguém vê quanto o anunciante gasta nem quanto vende. A tela diz isso.

## Etapas (máquina de estados do funil, modo novo `anuncios`)

**Fase 1, paga, antes de escolher**
1. `anuncios`: um pedido de anúncios da Meta **por palavra** (até 3 palavras separadas por vírgula, como a Pesquisa já aceita), só ativos, com vídeos, **sem a leitura por IA de cada anúncio** (`sem_leitura` já existe). Padrão 100 anúncios (opções 50, 100, 200).
2. `escolhendo` (por código, sem custo): agrupa por anunciante (`pageId`), junta anunciantes que apontam para o mesmo domínio registrável, calcula criativo-dias e a distribuição, tira anunciante sem destino de página (só rede social) e escolhe a **entrada do funil** de cada um: o destino usado por mais criativos ativos, sem os parâmetros de rastreio. Destino que é WhatsApp (`wa.me`) vira "WhatsApp direto" (sem página para ler). Destino que é host de checkout vira "checkout direto" e **nunca é aberto** (a trava dupla de hoje continua).

**Pausa: `aguardando`**
3. O funil **para** e mostra o ranking com os anunciantes já marcados (os 5 primeiros, ou 3, 5, 8, 20 como hoje). A pessoa desmarca quem não é concorrente (uma clínica que vende o procedimento, por exemplo, quando ela quer concorrentes de curso) e clica em Continuar. Motivo: a classificação da página errou no teste real, e a pessoa vê o custo da Fase 2 antes de pagar.

**Fase 2, paga, depois da confirmação**
4. `varrendo` e `lendo`: as mesmas etapas de hoje, sobre as páginas de entrada escolhidas.
5. `cruzando` (opção, padrão ligada): a busca no Google da mesma palavra, só para marcar, por código, em cada concorrente: "aparece nos anúncios pagos do Google" e "aparece nos resultados" (com a posição). Não escolhe ninguém.
6. `sintetizando`: a comparação pelo modelo forte, agora com a pergunta central: **o que os anunciantes que sustentam anúncio há meses têm em comum** (tipo de oferta, chamada, destino, formato, preço). Cada achado cita os concorrentes que o sustentam, conferido em código, como hoje.

O modo `google` (o funil de hoje) continua existindo. Funil criado antes disso vale `google`.

## O que se reaproveita e o que é novo

- Reaproveita: pedido de anúncios por palavra, `sem_leitura`, `diasNoAr`, destino e domínio de cada anúncio, varredura, leitura com print, busca no Google, síntese com citação conferida, teto de gasto, limite diário, trava contra checkout, um funil por projeto.
- Novo no Funil: o modo e as opções (`modo`, `anunciosNaBusca`, `cruzarComGoogle`); o ranking por criativo-dias (funções puras, testáveis); o estado `aguardando` e a tela de escolha; a tela por anunciante (barra de idade dos criativos, entrada do funil, selos do Google).
- Novo na Pesquisa (versão 1.11.0): uma ação `criarBuscaDePaginas(termo, urls)` que cria uma busca sem consultar o Google e já com as páginas dadas, para a varredura e a leitura de hoje funcionarem sobre elas. É a mesma peça que o "Mapear um site" do plano vai precisar. **A verificar na construção:** o quanto a varredura e a leitura dependem de a página ter vindo de uma busca do Google.
- Dados (migração `0002` do Funil): `funil_concorrentes` ganha `anunciante_id` (o `pageId`), `nome`, `metricas jsonb` (criativos ativos, distribuição por idade, criativo-dias, mais antigo, cópias), `escolhido boolean` e `entrada jsonb` (a página, o WhatsApp ou o checkout de entrada). O índice único `funis_um_em_andamento` é refeito para incluir `aguardando`.
- `dependeVersoes` do Funil passa a exigir Pesquisa 1.11.0 ou mais.

## Custo (estimativa; nada disso foi medido neste modo)

Padrão: 100 anúncios (US$ 0,58 pelo preço publicado de US$ 0,0058, igual ao que o pedido de 10 anúncios cobrou no teste), 5 concorrentes (varredura e leitura, cerca de US$ 0,07), busca no Google (US$ 0,0385) e comparação (US$ 0,06): **cerca de US$ 0,74**, quase o mesmo do funil de hoje com 5 concorrentes e 10 anúncios (US$ 0,75), com um sinal muito melhor. Com 200 anúncios, cerca de US$ 1,32, acima do limite diário padrão de US$ 1 (o app bloqueia e avisa, como hoje). A Fase 1 custa cerca de US$ 0,58 antes de a pessoa confirmar; a tela mostra os dois valores.

## Limites e riscos

- **Amostra:** a busca por palavra traz anúncios cujo texto ou página casa com a palavra; anúncio sem a palavra não aparece, e 100 anúncios podem mostrar só uma parte dos criativos de cada anunciante. Mitigação: até 3 palavras (ex.: "harmonização facial, curso de harmonização, hof"). **Contar tudo de cada anunciante** (buscar pela página dele, com `view_all_page_id`) fica como opção futura: custaria cerca de US$ 0,17 por anunciante com 30 anúncios, e o ator **não foi testado** com esse tipo de endereço.
- **Mesmo negócio, várias páginas:** juntar pelo domínio de destino reduz, mas não elimina.
- **Relevância:** o ranking mostra quem anuncia muito, não quem é concorrente. Por isso a pausa para a pessoa escolher.
- **Anúncio esquecido:** um criativo velho pode estar ligado sem investimento real; o teto de 365 dias por criativo e a distribuição na tela limitam o efeito.
- **Biblioteca de Anúncios:** o formato dos dados pode mudar (já ficou fora de teste ao vivo: país diferente de Brasil, TikTok e Facebook orgânico).

## Testes

- Funções puras com testes: criativos distintos, teto de 365 dias, distribuição por idade, junção por domínio, escolha da entrada (página, WhatsApp, checkout), desempate.
- Máquina de estados com Apify e modelo de mentira: Fase 1, pausa, Continuar, desmarcar anunciante, cancelar na pausa, um funil por projeto com o novo estado, `google` continua igual, custo de cada etapa uma vez só (repetir a tarefa não paga duas vezes).
- Teste canário de isolamento entre projetos: já cobre as rotas novas.
- **Teste real (só com autorização do Tai):** uma palavra, 100 anúncios e 3 concorrentes, teto de US$ 1, e comparar o ranking com o que a Biblioteca de Anúncios mostra na tela.

## Fora desta versão

Contar tudo de cada anunciante pela página dele; Google Ads Transparency (só existe por atores da comunidade, nunca testados); seguir links de página em página; ler o checkout; funil a partir de um site em vez de palavra.

## Antes de vender

O Funil pelos anúncios substitui o funil de hoje como upsell. O zip `clonador-modulo-funil-1.0.0.zip` não deve ir à venda: ele tem o defeito da lista de gasto (corrigido no código, commit `fc35b26`) e o método antigo. Os zips só são refeitos depois de o Tai aprovar o app.

---

# Contrato entre servidor e tela (decisões fechadas para a construção)

## Estados

`ESTADOS_DO_FUNIL` passa a ser: `criado`, `colhendo`, `escolhendo`, `aguardando`, `buscando`, `varrendo`, `lendo`, `anuncios`, `cruzando`, `sintetizando`, `pronto`, `falhou`, `cancelado`. `EM_ANDAMENTO` é tudo menos `pronto`, `falhou` e `cancelado` (inclui `aguardando`, para o índice único "um funil por projeto" segurar a pausa).

- Modo `google` (o de hoje, sem mudar nada): `criado` → `buscando` → `varrendo` → `lendo` → `anuncios` → `sintetizando` → `pronto`.
- Modo `anuncios`: `criado` → `colhendo` → `escolhendo` → `aguardando` → `varrendo` → `lendo` (se ligada) → `cruzando` (se ligado) → `sintetizando` (se ligada) → `pronto`.
  - `colhendo`: cria o pedido de anúncios por palavra (`funis.pedido_id`) e espera a coleta. Sem anúncios ativos, o funil `falha` com a mensagem "A Meta não devolveu anúncios ativos para essas palavras. Tente outras palavras (até 3, separadas por vírgula)." e o "Continuar" desse caso responde 409 com o mesmo conselho (não paga de novo).
  - `escolhendo`: sem custo, só código. Lê os anúncios do pedido, roda `rankearAnunciantes`, grava os candidatos em `funil_candidatos` (marca como `escolhido` os N primeiros, N = `opcoes.concorrentes`) e passa para `aguardando`.
  - `aguardando`: o funil não faz nada. A tarefa `funil_avancar` termina (sem esperar em loop). `POST /funis/:id/confirmar` grava os escolhidos em `funil_concorrentes`, cria a "busca de páginas" (`criarBuscaDePaginas`, que vira `funis.busca_id`), confere o limite do dia para a Fase 2 (se não couber: 409, e o funil continua em `aguardando`) e enfileira `funil_avancar` na mesma transação. Depois disso `varrendo` e `lendo` são EXATAMENTE os de hoje, sobre `funil_concorrentes.pagina_id`.
  - Anunciante cuja entrada é WhatsApp ou checkout não tem página para abrir: entra em `funil_concorrentes` sem `pagina_id`, e as etapas `varrendo` e `lendo` ignoram quem não tem página. O checkout NUNCA é aberto.
  - `cruzando`: uma busca no Google da mesma palavra (`criarBuscaGoogle`, `funis.busca_cruzamento_id`, sem leitura de página) e depois, por código, marca em cada concorrente `google: { anunciosPagos, posicao }`: `anunciosPagos` verdadeiro se o domínio da entrada aparece nos anúncios pagos da busca; `posicao` é a melhor posição orgânica desse domínio, ou nulo. Não escolhe nem remove ninguém.
- Cancelar vale em qualquer estado em andamento, inclusive `aguardando`. Continuar só vale para `falhou` (e para o funil parado em andamento, como hoje); em `aguardando` responde 409.
- A estimativa do funil (`estimativa_usd`) é a do funil inteiro com N concorrentes. O teto continua `tetoDoFunil` e só é conferido antes de passo pago. Fase 1 paga (`colhendo`) é conferida contra o limite do dia ao criar; a Fase 2 é conferida na confirmação.

## Dados

- `funis`: novas colunas `pedido_id uuid` e `busca_cruzamento_id uuid` (sem chave estrangeira, como `busca_id`). `opcoes` (jsonb) ganha `modo?: "anuncios" | "google"` (ausente vale `google`), `anunciosNaBusca?: number` (50, 100 ou 200; padrão 100) e `cruzarComGoogle?: boolean` (padrão verdadeiro).
- Tabela nova `funil_candidatos` (cascata pelo funil): `id uuid`, `funil_id`, `posicao int` (1 é o primeiro do ranking), `anunciante_id text` (o `pageId`), `nome text`, `page_url text null`, `escolhido boolean`, `metricas jsonb`, `entrada jsonb`, `outros_anunciantes jsonb` (os `pageId` juntados pelo mesmo domínio). Único por `(funil_id, posicao)`.
- `funil_concorrentes` ganha `candidato_id uuid null` (de qual candidato veio) e `google jsonb null` (`{ anunciosPagos, posicao }`). `posicao` nesse modo guarda a posição do candidato no ranking, e `dominio` o domínio da entrada (ou `whatsapp.com`/o host do checkout, quando a entrada não é página; o domínio precisa ser único por funil, então anunciantes que caem no mesmo domínio já foram juntados antes).
- Migração `0002_funil_anuncios.sql` (SQL à mão, idempotente): colunas novas, tabela nova, e o índice único `funis_um_em_andamento` refeito com todos os estados em andamento.

## Tipos que a API devolve (a tela os espelha em `lib/types.ts`)

```ts
interface MetricasDoAnunciante {
  criativosAtivos: number          // criativos distintos ativos
  criativoDias: number             // soma dos dias no ar, teto de 365 por criativo
  sustentados90: number            // criativos ativos com 90 dias ou mais
  maisAntigoDias: number | null
  copias: number                   // soma de `duplicados` dos criativos ativos (cópias do mesmo criativo para públicos diferentes)
  distribuicao: { ate30: number; de31a90: number; de91a180: number; de181a365: number; acima365: number }
  formatos: { video: number; imagem: number; carrossel: number }
}
type EntradaDoFunil =
  | { tipo: "pagina"; url: string; dominio: string }
  | { tipo: "whatsapp"; url: string }
  | { tipo: "checkout"; url: string; plataforma: string | null }   // só registrada, nunca aberta
interface CandidatoDoFunil {
  id: string
  posicao: number
  anuncianteId: string
  nome: string
  pageUrl: string | null
  escolhido: boolean
  metricas: MetricasDoAnunciante
  entrada: EntradaDoFunil
}
```

## API

- `POST /api/funis`: corpo como hoje, mais `modo?: "anuncios" | "google"` (**a API assume `google` quando falta, para não quebrar o que existe; a tela sempre manda o modo**), `anunciosNaBusca?: 50 | 100 | 200`, `cruzarComGoogle?: boolean`. No modo `anuncios`, `termo` aceita de 1 a 3 palavras separadas por vírgula (`palavrasDoPedido`), e `anuncios` e `anunciosPorConcorrente` são ignorados (a Fase 1 é sempre a busca de anúncios).
- `GET /api/funis/estimativa`: aceita os mesmos campos novos na query. No modo `anuncios`, cada etapa traz `fase: 1 | 2` (a busca de anúncios é a Fase 1; o resto, a Fase 2) e a resposta traz `fase1Usd` e `fase2Usd`. No modo `google`, esses dois ficam nulos e as etapas não têm `fase`.
- `GET /api/funis`: cada item ganha `modo: "anuncios" | "google"`.
- `GET /api/funis/:id`: ganha `candidatos: CandidatoDoFunil[]` (vazio antes de `aguardando` e no modo `google`) e `descartados: number` (anunciantes sem página, WhatsApp nem checkout, como os que só apontam para rede social). Cada item de `concorrentes` ganha `anunciante: { nome: string; pageUrl: string | null; metricas: MetricasDoAnunciante; entrada: EntradaDoFunil } | null` e `google: { anunciosPagos: boolean; posicao: number | null } | null`. `etapas` segue a ordem do modo (`colhendo`, `aguardando`, `cruzando` entram só no modo `anuncios`), com `rotulo` e `detalhe` já traduzidos pelo servidor.
- `POST /api/funis/:id/confirmar`: corpo `{ candidatos: string[] }` (ids de `candidatos`; de 1 até `opcoes.concorrentes`). 202 `{ ok: true }`. 404 funil que não existe no projeto; 409 se o funil não está em `aguardando` ou se o limite do dia não comporta a Fase 2; 400 se algum id não é candidato desse funil ou a quantidade está fora do intervalo.

## Ranking (`ranking.ts`, funções puras com testes)

`rankearAnunciantes(anuncios, agora)` recebe os anúncios do pedido (formato, `externoId`, `dados: DadosAnuncio`) e devolve `{ candidatos, descartados }` já em ordem: mais `criativoDias`, depois mais `sustentados90`, depois mais `criativosAtivos`, depois o nome (estável). Regras: só anúncio `ativo` com `inicio`; criativo distinto = `grupoId` (ou `externoId`); dias = `diasNoAr` com teto de 365; junta anunciantes cuja entrada tem o mesmo domínio registrável (o de maior `criativosAtivos` dá o nome; os outros `pageId` vão em `outrosAnunciantes`); a entrada é o destino usado por mais criativos ativos, sem parâmetros de rastreio, classificado como `pagina`, `whatsapp` (wa.me, api.whatsapp.com, whatsapp.com), `checkout` (host de checkout conhecido) ou descartado (rede social, loja de aplicativo, sem destino).

## Pesquisa 1.11.0

`criarBuscaDePaginas({ id?, termo, pais, paginas: { url: string; titulo?: string }[] }, contexto?)` em `acoes-google.ts`: cria uma `buscas_google` já `pronta` (sem Google, sem custo, `resultados` = quantidade de páginas, `comAnuncios` falso, `estimativaUsd` zero) e as `paginas_google` (posição = ordem, domínio da URL, `tipo` em branco), idempotente com `id` reservado (uma segunda chamada com o mesmo id não duplica nada). A varredura e a leitura de hoje devem funcionar sobre ela sem mudar de comportamento para as buscas do Google.

## Regras de trabalho para quem constrói

- Trabalhar só em `~/Lab/projetos/clonador-funil-anuncios` (branch `funil-pelos-anuncios`). Nunca mexer em `~/Lab/projetos/clonador-de-criativos` (o app real do Tai está rodando lá).
- Nenhum commit, nenhum push. Nenhuma chamada a Apify, OpenRouter ou Jev de verdade: os testes usam respostas de mentira, como os existentes.
- Nunca rodar `pnpm modulo empacotar`, `pnpm pacotes` nem nada que grave em `pacotes/`. `pnpm modulo verificar` e `pnpm pacotes:testar` podem rodar (o segundo usa pasta temporária).
- Testes com banco: `TESTE_BANCO=1 DATABASE_URL=postgres://clonador:clonador@localhost:5433/funilanuncios_clonador_teste_int pnpm --filter server exec vitest run <arquivo>`.
- Todo passo pago continua idempotente: reivindicado por UPDATE com condição na mesma transação que enfileira, e provado por teste que falha quando a reivindicação é removida.
- Texto novo em pt, en e es, sem travessão (os testes de i18n exigem).
