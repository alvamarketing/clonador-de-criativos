# Favoritos de pessoas e negócios

Data: 5 de outubro de 2026. Pedido do Tai em 5 de outubro de 2026 ("pode seguir com os favoritos"), a partir do que ele descreveu: separar "favoritos que você acompanha" de "outras empresas que já apareceram" (BYU, Grupo Uninter e Santander Open Academy aparecem na lista e não interessam; Pedro Sobral interessa).

## Decisões

1. **Etiqueta ganha `favorita`.** Quem se acompanha em Redes sociais (acompanhado ligado à etiqueta) nasce favorito. Qualquer outra etiqueta o Tai marca com uma estrela.
2. **A escolha manual vale para sempre**: coluna `favorita_manual`. Estrela marcada ou tirada à mão nunca é desfeita pelo app. A regra automática só liga `favorita` quando `favorita_manual` é falso.
3. **Favoritar tira do oculto**: marcar a estrela numa etiqueta oculta a torna visível (`oculta = false` e `oculta_manual = true`). Um favorito nunca fica escondido.
4. **Juntar**: o destino fica favorito se a origem ou o destino eram, a não ser que o destino tenha escolha manual (então vale a dele). `favorita_manual` do destino vira verdadeiro se qualquer um dos dois tinha escolha manual.
5. **Backfill na migração** (`0008_favoritas.sql`): toda etiqueta que já tem acompanhado vira favorita (`favorita_manual` falso).
6. **Página "Pessoas e negócios"**: dois grupos, "Favoritos" (padrão, com contagem) e "Apareceram nas pesquisas" (com contagem). Sem favorito nenhum, abre em "Apareceram nas pesquisas" com uma dica explicando a estrela. O filtro Pessoas/Negócios, a busca e "Mostrar ocultas" valem nos dois grupos. Estrela em cada cartão e no cabeçalho da página da etiqueta (botão com `title`).
7. **Barra de etiquetas das listas**: mostra os favoritos primeiro. Se a lista tem pelo menos um favorito, os demais ficam atrás de um botão "Outros (N)"; sem nenhum favorito, mostra todos como hoje. A etiqueta escolhida na URL aparece sempre.
8. **Selos nos cartões**: favoritos primeiro (com uma estrela pequena), depois os mais frequentes no item.
9. **API**: `Etiqueta` e `EtiquetaResumo` ganham `favorita: boolean`; `PATCH /api/etiquetas/:id` aceita `favorita?: boolean`; `GET /api/etiquetas` ordena favoritas primeiro e depois como já ordenava.

## Fora desta etapa

Favoritar anúncios, páginas e posts (itens soltos), que alimentam o Lead ideal: etapa 8 do plano.

## Testes

Servidor: migração e backfill; acompanhado liga vira favorito; escolha manual nunca desfeita; favoritar oculto desoculta; juntar; ordenação da lista e dos selos; `favorita` nas listas de pedidos, buscas, acompanhados e clones; isolamento por projeto. Tela: lógica pura de grupos, contagens, barra com "Outros" e ordenação dos selos.
