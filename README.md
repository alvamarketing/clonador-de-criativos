# Clonador de Criativos

Estude o que funciona nos anúncios e perfis da concorrência e crie as suas próprias peças a partir disso. O app lê cada anúncio ou publicação por inteiro (fala, imagem, texto e formato), mostra os padrões que puxam o resultado para cima e abre a anatomia de cada peça: gancho, desenvolvimento, prova e chamada para ação. Quando você clona, a peça nova é **inspirada na ideia**, nunca uma cópia: o texto é escrito do zero para a sua marca e o gerador não recebe a imagem original.

Quem instala traz as próprias chaves (OpenRouter, Apify e, se quiser, Jev) e cola cada uma em Configurações. O app confere a chave, guarda cifrada e nunca mais mostra o valor.

**Primeira vez aqui?** Abra o [INSTALAR.md](INSTALAR.md) (português), o [INSTALL.md](INSTALL.md) (English) ou o [INSTALAR.es.md](INSTALAR.es.md) (español). Eles levam do zip aberto até o app no navegador.

## O que o app faz

- **Projetos:** o seletor no alto do menu separa a pesquisa por projeto (Projeto A, B, C). Cada projeto tem seus pedidos, anúncios, perfis, buscas, marcas, criativos e custos; as chaves, o limite diário, o idioma e a aparência são do app inteiro. Projeto se arquiva (e se desarquiva), nunca se apaga.
- **Pessoas e negócios:** etiquetas automáticas que reúnem tudo de uma pessoa ou de um negócio (orgânico, anúncios, concorrentes, buscas do Google e criativos). Elas nascem dos nomes que o app já guarda, aparecem como filtro no alto de cada lista e como selos nos cartões, e você marca os **favoritos** com uma estrela (quem você acompanha em Redes sociais já entra como favorito); sites que só apareceram numa busca do Google ficam ocultos até aparecer de outra forma.
- **Novo pedido** (página inicial): o único lugar de começar uma pesquisa. Você escolhe **onde buscar** (Anúncios, Google ou Redes sociais) e **buscar por** (palavra, site ou perfil), vê o custo estimado antes de gastar e pede. As combinações que ainda não existem aparecem como "em breve".
- **Anúncios:** busca na Meta Ad Library. Cada pedido mostra os anúncios (imagem, carrossel e vídeo) lidos por IA, "Comece por estes", filtros, padrões (rótulos, destinos, textos repetidos) e o painel de cada anúncio. A nota do anúncio é 80% tempo no ar (comparado aos outros do pedido) e 20% clareza da leitura, porque a Meta não mostra curtidas de anúncio comum.
- **Anúncios por site:** o endereço de um site vira a lista de quem anuncia para ele, agrupada por página de destino, com os textos mais usados, o que está há mais tempo no ar e as variações. Mora em Anúncios, ao lado dos pedidos por palavra.
- **Google:** o histórico das buscas pela palavra no Google, com a leitura das páginas e a síntese do que elas têm em comum.
- **Redes sociais:** perfis que você acompanha, cada um com uma conta em cada rede (**Instagram, TikTok, Facebook e YouTube**), foto de perfil, seguidores e a **taxa de engajamento** (curtidas mais comentários, divididos pelos seguidores no dia da coleta; a do perfil é a mediana das publicações). A página do perfil compara as redes lado a lado e destaca onde ele engaja mais. **Atualizar** busca só o que é novo desde a última coleta, com o custo máximo à vista antes de gastar, e **Atualizar sozinho** repete isso a cada dia, semana, quinzena ou mês (o servidor precisa estar ligado; respeita o limite diário de gasto). O YouTube traz títulos, números e capas, mas a IA não lê o vídeo (o Apify não entrega o arquivo).
- **Criativos:** tudo o que já foi clonado, com estado, imagens prontas e custo. "Novo criativo" abre a escolha do que clonar entre o que você já analisou.
- **Marcas e materiais:** cartões com vitrine de até 3 imagens; clicar abre o editor de dados, cores e materiais da marca.
- **Clonar:** cinco etapas (referência, sua marca, textos, custo e resultado). Você edita os textos sugeridos, vê o custo antes e autoriza. As imagens saem uma por lâmina, com comparação ao lado da referência, aprovação e download em .zip. Vídeo ainda não clona.
- **Custos:** gasto de hoje e do mês, gráfico dos 14 dias, por serviço, últimos gastos, o preço de cada etapa e o **limite diário de gasto**, que se muda ali mesmo.
- **Configurações:** chaves, **Aparência** (idioma, tema claro, escuro ou do sistema, cor de destaque, fundo de luz em movimento) e **Marca** (nome e logo próprios, para quem revende o app).

## Idiomas

Português, inglês e espanhol, nas telas, nas mensagens do servidor e nos INSTALAR. O idioma é uma escolha do app inteiro (Configurações, Aparência) e a primeira abertura parte do idioma do navegador. A IA escreve no idioma do app, num idioma fixo ou no da referência, à escolha. Para traduzir um módulo novo, veja [docs/modulos/IDIOMAS.md](docs/modulos/IDIOMAS.md).

## Rodar

Requisitos: Node 22 ou superior, pnpm e Docker.

```bash
pnpm install
pnpm db:subir
pnpm dev:all
```

A tela abre em `http://localhost:5310` e a API em `http://127.0.0.1:3310/api`. O banco usa a porta 5433. Abra **Configurações** e cole as suas chaves.

Para testar a leitura com um vídeo seu:

```bash
pnpm --filter server importar-local --usuario perfil.exemplo --video /caminho/video.mp4
```

Outros comandos: `pnpm test`, `pnpm typecheck`, `pnpm lint`.

### Testar sem gastar nada

O teste de integração passa pela API e pelo banco de verdade, com o Apify de mentira. Ele usa um banco só dele (e apaga as tabelas a cada teste, por isso recusa qualquer outro nome de banco):

```bash
docker exec clonador-postgres psql -U clonador -d postgres -c "create database clonador_teste_int"
TESTE_BANCO=1 DATABASE_URL=postgres://clonador:clonador@localhost:5433/clonador_teste_int pnpm --filter server test
```

## Portas

O Clonador usa **5310** (tela), **3310** (API) e **5433** (banco), escolhidas para não esbarrar nos outros projetos da máquina. Se uma delas estiver ocupada, o programa para e avisa, em vez de pular para outra porta.

## Módulos

O produto se divide em um **núcleo** (fila, cofre de chaves, custos, Configurações, menu) e **módulos** que se encaixam nele. Cada módulo vem num zip que espelha as pastas do projeto, com um `INSTALAR.md` gerado.

| Módulo | O que traz | Precisa de |
|---|---|---|
| Pesquisa (base) | Novo pedido, Anúncios, Google, Redes sociais, Pessoas e negócios | nada |
| Criação | Criativos, Marcas e materiais, clonar peça | Pesquisa |

```bash
pnpm modulo listar                 # o que está instalado e se está íntegro
pnpm modulo verificar              # confere arquivos, dependências e banco
pnpm modulo instalar <zip>         # instala ou atualiza um módulo
pnpm modulo remover <id>           # remove (os dados continuam no banco)
pnpm modulo novo <id> "<Nome>"     # esqueleto de um módulo novo
pnpm pacotes base                  # gera pacotes/clonador-base-<versão>.zip
pnpm pacotes <id>                  # gera pacotes/clonador-modulo-<id>-<versão>.zip
pnpm pacotes:testar                # instala os zips do zero numa pasta vazia e confere tudo
```

Um módulo é dono de cinco lugares: `modulos/<id>.json` (manifesto), `modulos/arquivos/<id>.json` (lista de arquivos com impressão digital), `apps/server/src/modulos/<id>/`, `apps/web/src/modulos/<id>/` e `docs/modulos/<id>/`. Instalar nunca edita um arquivo do núcleo: o servidor descobre a pasta do módulo ao ligar e a tela descobre o `index.tsx` dele ao carregar. Onde um módulo precisa de outro (o botão "Clonar este criativo" da Pesquisa, por exemplo), o núcleo deixa um **encaixe** que o outro preenche; sem ele, aparece um aviso "faz parte do módulo X". O teste `src/fronteiras.test.ts` falha se o núcleo importar um módulo, ou se um módulo importar outro que não declarou em `depende`.

## Estrutura

```
apps/web        tela (React, Vite, Tailwind, shadcn/ui)
apps/server     API, fila de tarefas e provedores (Hono, Postgres, Drizzle)
modulos/        manifesto de cada módulo (e, em modulos/arquivos/, a lista dos arquivos dele)
docs/modulos/   documentação de cada módulo, com o INSTALAR.md
storage/        vídeos baixados (fora do Git; mídia de terceiros fica só na sua máquina)
```

Em `apps/server/src` (núcleo):

- `db/schema.ts`: tabelas do núcleo (fila, custos, chaves, ajustes). Todo registro tem um espaço dono, para o login entrar depois sem refazer nada.
- `queue.ts`: fila feita com uma tabela. Falha passageira (provedor sobrecarregado) volta para a fila com espera crescente.
- `segredos.ts` e `crypto.ts`: o cofre de chaves. Cifra com AES-256-GCM e só diz se a chave existe, nunca o valor.
- `modulos.ts`, `migrador.ts` e `servicos.ts`: carregam os módulos pela ordem das dependências, aplicam as migrações SQL de cada um (tabela `_migracoes`) e deixam um módulo oferecer um serviço a outro sem importá-lo.
- `routes/api.ts`: rotas do núcleo (`/saude`, `/fila`, `/custos`, `/modulos`).

Em `apps/server/src/modulos/<id>`: `routes/` (rotas), `jobs/` (tarefas da fila), `providers/` (cada serviço externo numa peça separada: OpenRouter, Jev, Apify), `migracoes/` (SQL numerado) e `schema.ts`. Na Pesquisa, `anuncios.ts` e `anuncios-analise.ts` limpam a resposta do Apify e calculam nota, destinos e textos repetidos.

Para criar uma migração nova num módulo, escreva o próximo arquivo `NNNN_nome.sql` na pasta `migracoes/` dele. Nunca edite uma migração que já foi aplicada.

## Custo e segurança

- Cada chamada paga vira uma linha em `custos`. O valor do OpenRouter é o custo que ele informa em cada resposta.
- `ORCAMENTO_USD_DIA` (padrão US$ 1) pausa a fila quando o dia estoura, sem gastar tentativa.
- O servidor só aceita conexões da própria máquina (`HOST=127.0.0.1`). Não há login na primeira versão, então não exponha o servidor na internet.
- Os vídeos e imagens vão ao OpenRouter só dentro do pedido de leitura, sem upload separado guardado por lá.
- A mídia só é baixada de endereços do Instagram, Facebook, TikTok, YouTube e do Apify (`cdninstagram.com`, `fbcdn.net`, `tiktokcdn.com`, `ytimg.com`, `ggpht.com`, `apifyusercontent.com` e parecidos), cada redirecionamento é conferido, e há teto de tamanho.
- Os links de mídia do Instagram expiram em horas, então o download entra na fila logo depois da coleta.

## Chaves

Quem instala traz as próprias chaves e as cola em Configurações. A chave guardada pelo app vale primeiro. Se não houver, o servidor usa a variável de ambiente equivalente.

| Serviço | Para que serve | Variável alternativa | Estado |
|---|---|---|---|
| OpenRouter | ler vídeo e imagem, escrever textos e gerar imagens | `OPENROUTER_API_KEY` (e `OPENROUTER_BASE_URL`, `OPENROUTER_MODELO_LEITURA`, `OPENROUTER_MODELO_SINTESE`) | funcionando (testado ao vivo em 3 de outubro de 2026) |
| Jev | classificar e dar o papel de cada trecho | `TYPESAFE_API_KEY` | funcionando |
| Apify | coletar publicações, anúncios e páginas do Google | `APIFY_TOKEN` | funcionando |
| (Apify, anúncios) | buscar anúncios na Meta Ad Library (ator `apify/facebook-ads-scraper`, US$ 0,0058 por anúncio, preço publicado, ainda não medido em uso real) | a mesma chave do Apify | código pronto, testado com resposta simulada |

A chave que protege o cofre fica em `storage/.chave-mestra` (ou em `CHAVE_MESTRA`). Faça backup dela com o banco: sem ela, as chaves salvas precisam ser coladas de novo.

Decisões de produto e de tecnologia: [docs/DECISOES.md](docs/DECISOES.md).
