# Etiquetas: reunir tudo de uma pessoa ou de um negócio

Data: 4 de outubro de 2026. Aprovado pelo Tai em 4 de outubro de 2026 ("Aprovado, pode construir").

## Problema

O histórico de Anúncios, Concorrentes (pelo site e pela palavra), Orgânico e Criativos é uma fila só por tela. O Tai quer achar tudo o que for de uma pessoa (Pedro Sobral) ou de um negócio (UNINOVE) em qualquer tela, sem digitar nada para criar o agrupamento.

## Decisões

1. **Etiqueta** = uma pessoa ou um negócio, por projeto. Nasce sozinha dos nomes que o app já guarda:
   - o nome de quem se acompanha no Orgânico (prioridade de nome 3);
   - o nome da página que anuncia na Meta (`perfis.nome` de `meta_ads`) e o nome de contas sociais (prioridade 2);
   - o domínio das páginas do Google e o domínio de um pedido por site (prioridade 1, o nome mostrado é o domínio registrável, por exemplo `vivadehof.com.br`).
2. **Juntar sozinho quando o nome bate** (regras em `apps/server/src/modulos/pesquisa/etiquetas-chaves.ts`): chave = minúsculas, sem acento, só letras e números. "Pedro Sobral", o usuário `pedrosobral` e `pedrosobral.com.br` dão a chave `pedrosobral`. Também junta quando uma chave curta é o começo do nome (primeiras palavras coladas): `grancursosonline` junta com "Gran Cursos Online - Concursos Públicos". Quando não bate, o botão "Juntar com..." resolve.
3. **Tipo pessoa ou negócio**: uma chamada barata ao modelo de texto por etiqueta nova (cerca de US$ 0,0001), registrada em Custos. A pessoa troca com um clique, e a troca manual nunca é desfeita pelo app. Sem chave do OpenRouter, o tipo fica em branco.
4. **Onde aparece**: (a) barra de etiquetas no alto de Anúncios, Concorrentes (as duas abas), Orgânico e Criativos, escolhida pela URL (`?etiqueta=<id>`); (b) selos de etiqueta em cada cartão do histórico; (c) página "Pessoas e negócios" (menu Pesquisar) com a lista e, por etiqueta, uma página que reúne tudo.
5. **Sem dado duplicado**: a etiqueta é ligada por coluna só em quatro tabelas (`acompanhados`, `perfis`, `paginas_google`, `pedidos`). Buscas do Google, pedidos de anúncios e criativos descobrem as etiquetas pelo que contêm.
6. **Por projeto**, como todo o resto. Etiqueta de outro projeto não existe (404).
7. **Não vira etiqueta**: domínio de rede social, plataformas (hotmart, kiwify, wa.me, linktr.ee e parecidas), governo (`gov.br`, `jus.br`, `leg.br`, `mp.br`, `.gov`), página de tipo `rede_social`, `marketplace`, `fora_do_assunto` ou ainda sem tipo. Endereço de rede social só LIGA a uma etiqueta que já existe (pelo usuário, como `instagram.com/pedrosobral`), nunca cria uma.
8. **Ocultar**: etiqueta ocultada some das barras e da lista (há um interruptor "mostrar ocultas"), mas os vínculos ficam. Não existe apagar.

## Modelo de dados (migração `0005_etiquetas.sql` da Pesquisa)

```
etiquetas(id uuid pk, espaco_id uuid fk espacos, nome text, nome_prioridade smallint default 1, nome_manual boolean default false,
          tipo text null ('pessoa' | 'negocio'), tipo_manual boolean default false, oculta boolean default false, criado_em timestamptz)
etiqueta_chaves(espaco_id uuid fk espacos, chave text, etiqueta_id uuid fk etiquetas on delete cascade, pk(espaco_id, chave))
acompanhados.etiqueta_id, perfis.etiqueta_id, paginas_google.etiqueta_id, pedidos.etiqueta_id: uuid null fk etiquetas on delete set null (com índice)
```

`pedidos.etiqueta_id` só é usado em pedido por site (o domínio do concorrente). Os perfis de um acompanhado herdam a etiqueta dele.

## Sincronização (`sincronizarEtiquetas()`, idempotente, dentro do projeto atual)

Serializada por projeto (uma de cada vez). Passos:

1. Carrega todas as etiquetas do projeto com suas chaves.
2. Monta candidatos dos itens sem etiqueta: acompanhados (nome, mais as chaves dos usuários das contas), perfis `meta_ads` com nome, páginas do Google com tipo permitido (marca do domínio; ou o identificador da rede para só ligar), pedidos `site` (marca do domínio).
3. Para cada candidato: acha etiqueta (`acharEtiqueta`); se não acha e o candidato pode criar, cria com o melhor nome e enfileira `classificar_etiqueta`; liga o item; registra as chaves novas do candidato (se livres). Etiqueta já existente com prioridade de nome menor e `nome_manual` falso ganha o nome melhor.
4. Os perfis de um acompanhado recebem a etiqueta do acompanhado.

Quando roda: ao ligar o servidor (cada projeto ativo), em `GET /etiquetas`, e no fim das tarefas `coletar_anuncios`, `coletar_perfil` e `classificar_resultados_google` (falha de etiqueta nunca derruba a coleta).

## API (Pesquisa)

Formato `Etiqueta`:

```
{ id, nome, tipo: "pessoa" | "negocio" | null, oculta: boolean,
  contagens: { organico, anuncios, concorrentes, buscas, paginas, criativos } }
```

- `organico`: acompanhados da etiqueta. `anuncios`: pedidos por palavra que têm anúncio de um perfil da etiqueta. `concorrentes`: pedidos por site que têm anúncio de um perfil da etiqueta ou `pedidos.etiqueta_id`. `buscas`: buscas do Google com página da etiqueta. `paginas`: páginas do Google. `criativos`: clones (pelo serviço da Criação; 0 se o módulo não está instalado).
- `GET /etiquetas` (sincroniza antes; esconde as ocultas; `?ocultas=1` inclui) devolve `Etiqueta[]`, mais cheias primeiro e depois por nome.
- `GET /etiquetas/:id`: `Etiqueta` ou 404.
- `PATCH /etiquetas/:id` com `{ nome?, tipo?, oculta? }`: nome vira manual, tipo vira manual.
- `POST /etiquetas/:id/juntar` com `{ comId }`: junta `:id` DENTRO de `comId` (move chaves e vínculos, apaga a de origem, mantém o nome e o tipo do destino). Devolve a `Etiqueta` do destino. Erros: 404 se alguma não é do projeto, 400 se forem a mesma.
- Filtro `?etiqueta=<uuid>` em `GET /pedidos`, `GET /buscas-google`, `GET /acompanhados` e `GET /clones` (Criação).
- Cada item dessas quatro listas ganha `etiquetas: { id, nome, tipo }[]` (até 6, as mais frequentes no item primeiro, sem ocultas) e `etiquetasMais: number` (quantas ficaram de fora).
- Serviço novo `etiquetas.criativosPorEtiqueta` (núcleo `servicos.ts`, registrado pela Criação): `() => Promise<Record<string, number>>` no projeto atual.

## Tela (Pesquisa; a Criação usa o mesmo filtro)

- `FiltroEtiquetas` (barra de chips, alinhada ao padrão do app): mostra só as etiquetas com itens naquele tipo de lista, agrupadas "Todos | Pessoas | Negócios", com busca quando há mais de 10. Estado na URL (`?etiqueta=`). Escolher de novo desmarca.
- `EtiquetaSelo` nos cartões (clicar filtra a lista atual; nos cartões de outra tela, leva à página da etiqueta).
- Página `/etiquetas` ("Pessoas e negócios") e `/etiquetas/:id` (reúne Orgânico, Anúncios, Concorrentes, Buscas do Google e Criativos reaproveitando os cartões e os endpoints de lista com `?etiqueta=`; ações: renomear, tipo, juntar com..., ocultar).
- Textos em pt, en e es, sem travessão.

## Versões

Núcleo 1.4.0 (serviço novo), Pesquisa 1.4.0, Criação 1.2.0, ambos com `nucleoMinimo` 1.4.0. Regenerar `pnpm modulo empacotar`.

## Testes

Unidade das regras de chave e de junção; integração da sincronização (cria, junta, não cria para plataforma nem governo, idempotente, nome melhor vence, trabalho em dois projetos); filtros e selos nas quatro listas; juntar e ocultar; tarefa de tipo com o modelo simulado (sem chave não falha); o teste canário de isolamento cobre as rotas novas; testes da tela dos componentes novos.

## Atualizações depois da aprovação (4 de outubro de 2026)

1. **Etiqueta nascida só de página do Google nasce oculta** (decisão do Tai). Acompanhado, anunciante e pedido por site tornam visível uma etiqueta que o app havia escondido; página do Google e endereço de rede social nunca mudam `oculta`. Ocultar ou mostrar à mão grava `etiquetas.oculta_manual` e o automático nunca desfaz.
2. **Tipo em lote**: a tarefa `classificar_etiquetas` recebe até 40 ids e faz uma chamada ao modelo (substitui `classificar_etiqueta`, uma chamada por etiqueta). Etiqueta oculta não é classificada. O gancho `chave.salva` do OpenRouter enfileira as que ficaram sem tipo.
3. **Chaves com origem**: `etiqueta_chaves.identificador` marca a chave que veio de domínio, usuário ou identificador de rede. Casar pelo começo do nome só vale quando o lado curto é um identificador, e só os identificadores são gravados nesse caso (evita a "chave ímã" que juntava "João Pedro Alves" com "João Pedro Barbosa").
4. **Domínios**: listas de segundo nível, governo e construtores ampliadas, e marca que seja palavra de sufixo ou plataforma não vira etiqueta.
5. **Nome do acompanhado**: se o nome é só o @usuário e existe nome coletado da conta, vale o coletado; "nome melhor vence" passa a valer com prioridade maior ou igual quando o nome não é manual.
