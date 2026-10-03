# Clonador de Criativos

Estude o que funciona nos perfis e anúncios da concorrência e use isso para criar os seus.

O app lê cada publicação por inteiro (fala, imagem, texto e formato), mostra o mix de conteúdo, aponta os padrões que puxam a nota para cima e abre a anatomia de cada peça: gancho, desenvolvimento, prova e chamada para ação.

**Estado atual (2 de outubro de 2026):**

- A tela mostra os perfis do servidor. Enquanto não há perfil seu, mostra exemplos fictícios, e avisa quando faz isso.
- Em Configurações você cola as chaves (OpenRouter, Jev, Apify). O app confere a chave, guarda cifrada e nunca mais mostra o valor.
- O servidor guarda perfis e publicações num banco, tem uma fila de tarefas, lê vídeos pelo OpenRouter e classifica pelo Jev (rótulos e papel de cada trecho), com registro de custo e teto de gasto por dia.
- O botão **Analisar novo perfil** pede o perfil e a quantidade, mostra o custo estimado e só então gasta. O servidor coleta pelo Apify, baixa capas, lâminas e vídeos, lê cada vídeo, imagem e carrossel pelo OpenRouter e classifica pelo Jev. A tela acompanha o andamento sozinha.
- No carrossel, o painel da publicação mostra as lâminas e o que está escrito em cada uma.
- **Clonar criativo** (imagem e carrossel): no painel da publicação, o botão leva a cinco etapas: referência, sua marca, textos, custo e resultado. As marcas ficam salvas, com cores, logo e fotos. O modelo sugere os textos, você edita, vê o custo antes e autoriza. As imagens saem uma por lâmina (a primeira vira âncora de estilo das outras), com comparação ao lado da referência, aprovação e download em .zip. Vídeo ainda não clona.
- **Três chaves bastam: Apify, Jev e OpenRouter.** O OpenRouter lê vídeo e imagem, escreve os textos do clone e gera as imagens (modelos Nano Banana), com uma chave só. Em dólar, e o app grava o custo que o próprio OpenRouter informa em cada chamada. Você precisa de saldo na sua conta do OpenRouter.
- **Gerador opcional:** o **izi** (Easy App), para quem prefere gastar os créditos que já tem. Pede uma chave com permissão de gerar, criada em Conta, Conectar agentes, e colada em Configurações. O endereço do servidor já vem pronto.
- **Limite do vídeo:** o vídeo vai dentro do pedido ao OpenRouter, então vídeos acima de 14 MB são recusados com mensagem clara. O Gemini direto aceitava arquivos maiores, por upload separado.
- A nota (0 a 100) de um formato aparece quando há pelo menos 3 publicações dele lidas, com curtidas e comentários.

**Telas (3 de outubro de 2026):**

- **Novo pedido** (página inicial): escolhe o tipo de pesquisa (anúncios por palavra, concorrente por site, perfil do Instagram), mostra o custo estimado e pede. A análise roda ao clicar; só a geração de imagem pede confirmação.
- **Anúncios:** buscas na Meta Ad Library pelo Apify. Cada pedido mostra os anúncios (imagem, carrossel e vídeo) lidos pelo OpenRouter e classificados pelo Jev, "Comece por estes", filtros, padrões (rótulos, destinos, textos repetidos) e o painel de cada anúncio. A nota do anúncio é 80% tempo no ar (comparado aos outros do pedido) e 20% clareza da leitura, porque a Meta não mostra curtidas de anúncio comum.
- **Concorrentes:** o endereço de um site vira a lista de quem anuncia para ele, agrupada por página de destino, com os textos mais usados, o que está há mais tempo no ar e as variações.
- **Orgânico:** perfis do Instagram (já existia).
- **Criativos:** tudo o que já foi clonado, com estado, imagens prontas e custo. "Novo criativo" abre a escolha do que clonar entre o que você já analisou.
- **Marcas e materiais:** cartões com vitrine de até 3 imagens; clicar abre o editor de dados, cores e materiais.
- **Custos:** gasto de hoje e do mês, gráfico dos 14 dias, por serviço, últimos gastos, o preço de cada etapa numa janelinha (medido ou estimado) e o **limite diário de gasto, que se muda ali mesmo**.
- **Clonar** cria uma peça **nova, inspirada na ideia** do post, nunca uma cópia: o texto é escrito do zero para a sua marca (o texto original não vai ao modelo) e o gerador **não recebe a imagem original**, só o texto novo, a função da lâmina, a marca e os materiais dela.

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

Para ver as telas com dados fictícios (pedidos, concorrentes, clones, custos), sem tocar nos seus:

```bash
docker exec clonador-postgres psql -U clonador -d postgres -c "create database clonador_teste"
DATABASE_URL=postgres://clonador:clonador@localhost:5433/clonador_teste pnpm --filter server semear-teste
DATABASE_URL=postgres://clonador:clonador@localhost:5433/clonador_teste STORAGE_DIR=/tmp/clonador-teste-storage PORT=3311 pnpm --filter server start
API_URL=http://127.0.0.1:3311 pnpm --filter web exec vite --port 5311
```

## Portas

O Clonador usa **5310** (tela), **3310** (API) e **5433** (banco), escolhidas para não esbarrar nos outros projetos da máquina. Se uma delas estiver ocupada, o programa para e avisa, em vez de pular para outra porta.

## Estrutura

```
apps/web        tela (React, Vite, Tailwind, shadcn/ui)
apps/server     API, fila de tarefas e provedores (Hono, Postgres, Drizzle)
storage/        vídeos baixados (fora do Git; mídia de terceiros fica só na sua máquina)
```

Em `apps/server/src`:

- `db/schema.ts`: tabelas. Todo registro tem um espaço dono, para o login entrar depois sem refazer nada.
- `queue.ts`: fila feita com uma tabela. Falha passageira (provedor sobrecarregado) volta para a fila com espera crescente.
- `segredos.ts` e `crypto.ts`: o cofre de chaves. Cifra com AES-256-GCM e só diz se a chave existe, nunca o valor.
- `anuncios.ts` e `anuncios-analise.ts`: limpam a resposta do Apify (formato, mídia, destino, dias no ar), montam a busca na Ad Library, estimam o custo e calculam nota, destinos e textos repetidos.
- `providers/`: cada serviço externo numa peça separada. Hoje o OpenRouter (leitura, textos e imagens), o Jev (classificação), o Apify (coleta) e o izi (imagens, opcional).
- `jobs/`: o que cada tipo de tarefa faz.
- `routes/api.ts`: rotas da API.

## Custo e segurança

- Cada chamada paga vira uma linha em `custos`. O valor do OpenRouter é o custo que ele informa em cada resposta.
- `ORCAMENTO_USD_DIA` (padrão US$ 1) pausa a fila quando o dia estoura, sem gastar tentativa.
- O servidor só aceita conexões da própria máquina (`HOST=127.0.0.1`). Não há login na primeira versão, então não exponha o servidor na internet.
- Os vídeos e imagens vão ao OpenRouter só dentro do pedido de leitura, sem upload separado guardado por lá.
- A mídia só é baixada de endereços do Instagram e do Apify (`cdninstagram.com`, `fbcdn.net`, `apifyusercontent.com`), cada redirecionamento é conferido, e há teto de tamanho.
- Os links de mídia do Instagram expiram em horas, então o download entra na fila logo depois da coleta.

## Chaves

Quem instala traz as próprias chaves e as cola em Configurações. A chave guardada pelo app vale primeiro. Se não houver, o servidor usa a variável de ambiente equivalente.

| Serviço | Para que serve | Variável alternativa | Estado |
|---|---|---|---|
| OpenRouter | ler vídeo e imagem, escrever textos e gerar imagens | `OPENROUTER_API_KEY` (e `OPENROUTER_BASE_URL`, `OPENROUTER_MODELO_LEITURA`) | funcionando (testado ao vivo em 3 de outubro de 2026) |
| Jev | classificar e dar o papel de cada trecho | `TYPESAFE_API_KEY` | funcionando |
| Apify | coletar as publicações de um perfil | `APIFY_TOKEN` | funcionando |
| (Apify, anúncios) | buscar anúncios na Meta Ad Library (ator `apify/facebook-ads-scraper`, US$ 0,0058 por anúncio, preço publicado, ainda não medido em uso real) | a mesma chave do Apify | código pronto, testado com resposta simulada |
| izi (Easy App) | gerar as imagens do clone com seus créditos | `IZI_API_KEY` (e `IZI_MCP_URL`, só para servidor próprio) | conexão e cotação prontas, primeira geração real pendente |

A chave que protege o cofre fica em `storage/.chave-mestra` (ou em `CHAVE_MESTRA`). Faça backup dela com o banco: sem ela, as chaves salvas precisam ser coladas de novo.

Decisões de produto e de tecnologia: [docs/DECISOES.md](docs/DECISOES.md).
