# Pesquisar do mesmo jeito: um pedido só para todas as fontes

Data: 5 de outubro de 2026. Aprovado pelo Tai em 5 de outubro de 2026 ("perfeito na ordem, pode seguir").

## Problema

Cada tela de pesquisa tem um jeito diferente de começar um pedido: Anúncios manda para a página Novo pedido; Concorrentes tem um formulário próprio (que repete o "por site") e o Google tem outro; Orgânico abre uma janelinha; a página Novo pedido tem palavra, site e perfil, mas não tem o Google. Os campos são quase os mesmos e o que muda é só a fonte. O Tai quer o mesmo comportamento em todas.

## Modelo

Dois campos: **Onde buscar** (a fonte) e **Buscar por** (o alvo).

| Onde buscar | Palavra | Site | Perfil |
|---|---|---|---|
| Anúncios (Meta Ad Library) | tem | tem | em breve |
| Google | tem | em breve | (não existe) |
| Redes sociais | em breve | (não existe) | tem (Instagram, TikTok, Facebook, YouTube) |

Combinação que ainda não existe aparece desabilitada, com a dica "em breve". Combinação que não faz sentido (Google por perfil, Redes por site) não aparece.

## Decisões

1. **Página Novo pedido (`/`) é o único lugar** de começar um pedido. O endereço guarda a escolha: `/?fonte=anuncios|google|redes&por=palavra|site|perfil`. O formato antigo `?tipo=palavra|site|perfil` continua valendo (palavra e site viram fonte anuncios; perfil vira fonte redes). Cada combinação mantém o que a pessoa digitou ao trocar e voltar.
2. **Campos por combinação** (reaproveita os formulários que já existem, sem mudar custo, estimativa nem endpoint):
   - Anúncios x Palavra e Anúncios x Site: como hoje, mais **País** (novo; Anúncios sempre buscou só o Brasil).
   - Google x Palavra: o formulário que hoje mora na aba Google de Concorrentes (palavra, país, resultados, anúncios pagos, "Tirar governo, faculdade e tribunal"), com a estimativa e a marca opcional.
   - Redes x Perfil: o que hoje faz a janelinha "Analisar novo perfil" e a aba Perfil do Novo pedido (rede, usuário, quantidade).
3. **Cada tela de pesquisa vira histórico**: lista, barra de etiquetas e um botão "Novo pedido" que leva a `/?fonte=<a fonte da tela>`. Nenhuma tela tem formulário ou janela própria de pesquisa.
4. **Menu Pesquisar**: Novo pedido, **Anúncios** (histórico dos pedidos por palavra e por site, cada cartão com a etiqueta "Por palavra" ou "Por site"), **Google** (histórico das buscas), **Redes sociais** (os perfis acompanhados) e Pessoas e negócios. "Concorrentes" e "Orgânico" deixam de existir no menu.
5. **Endereços**: novas listas em `/google` e `/redes`; `/concorrentes`, `/concorrentes/google` e `/organico` redirecionam para `/anuncios`, `/google` e `/redes` (quem tem o endereço antigo guardado não perde nada). Os endereços de detalhe existentes (`/anuncios/:id`, `/concorrentes/:id`, `/concorrentes/google/:id`, `/organico/:id`, `/perfil/:id`) continuam funcionando como estão.
6. **País nos Anúncios**: coluna nova `pedidos.pais` (nula vale Brasil), aceita no `POST /api/pedidos`, devolvida nas listas e no detalhe, e usada na coleta (`urlsDaBusca` já aceita `opcoes.pais`). Mesmos países da busca no Google.
7. **Criativos fica como está**: "Novo criativo" cria uma peça a partir do que já foi pesquisado, não é uma pesquisa.
8. **Textos** em pt, en e es. O manifesto da Pesquisa (`telas`, nos 3 idiomas) e o README refletem os nomes novos.

## Fora desta fase (de propósito)

As combinações em breve (Anúncios x Perfil, Google x Site = "Mapear um site", Redes x Palavra) entram uma a uma na etapa "Preencher o que falta", cada uma com teste real autorizado. Favoritos de pessoas e negócios é a etapa seguinte.

## Testes

Lógica pura da tela (quais combinações existem, leitura e escrita de `?fonte` e `?por`, compatibilidade com `?tipo`); servidor: `pais` no pedido (validação, gravação, coleta com o país certo, lista e detalhe, isolamento por projeto). Conferência no navegador de cada tela, dos redirecionamentos e do menu.
