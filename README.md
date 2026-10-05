# Clonador de Criativos

**Estude o que funciona na concorrência e crie as suas próprias peças a partir disso.** O Clonador junta, num app que roda no seu computador, a pesquisa de anúncios, de páginas de venda e de perfis de redes sociais, a leitura de tudo isso por IA e a criação de peças novas **inspiradas na ideia, nunca copiadas**.

> *English: a local app that researches competitor ads (Meta Ad Library), sales pages (Google) and social profiles (Instagram, TikTok, Facebook, YouTube), reads them with AI, shows the patterns that repeat, and helps you create original pieces inspired by them. You bring your own API keys. Installation guide: [INSTALL.md](INSTALL.md). License draft: [LICENSE.md](LICENSE.md).*

**Primeira vez aqui?** Abra o [INSTALAR.md](INSTALAR.md) (português), o [INSTALL.md](INSTALL.md) (English) ou o [INSTALAR.es.md](INSTALAR.es.md) (español). Eles levam do zip aberto até o app no navegador. Os termos de uso estão em [LICENCA.md](LICENCA.md).

---

## Para quem é

Agências, gestores de tráfego, infoprodutores e donos de negócio que hoje passam horas olhando anúncio, página e perfil de concorrente e querem **ver os padrões** (o que se repete, o que roda há mais tempo, como a oferta é montada) e **sair com um roteiro ou uma peça nova**, sem copiar ninguém.

## O que ele faz

### Pesquisar (módulo Pesquisa)

Tudo começa em **um só lugar**: o **Novo pedido**. Você escolhe **onde buscar** (Anúncios, Google ou Redes sociais) e **buscar por** (palavra, site ou perfil), vê o **custo estimado antes de gastar** e pede.

| Onde buscar | Palavra | Site | Perfil |
|---|---|---|---|
| **Anúncios** (Meta Ad Library) | sim | sim (quem anuncia para aquele site) | em breve |
| **Google** | sim | em breve | n/a |
| **Redes sociais** (Instagram, TikTok, Facebook, YouTube) | em breve | n/a | sim |

- **Anúncios:** cada anúncio (imagem, carrossel e vídeo) é lido por IA. O app mostra por onde começar, os padrões (rótulos, destinos, textos repetidos) e a anatomia de cada peça: gancho, desenvolvimento, prova e chamada. A nota do anúncio é 80% tempo no ar e 20% clareza da leitura, porque a Meta não mostra curtidas de anúncio comum. Escolha o **país** da busca (12 países).
- **Google:** a busca por palavra traz as páginas que aparecem, classificadas por tipo (venda direta, captura, conteúdo...). A **varredura barata** abre as páginas e acha, sem IA, **checkout, WhatsApp, redes e preço**, e guarda o **print da página inteira**. A **leitura funda** lê texto e print juntos (promessa, oferta, preço, seções, chamadas, contatos). A **síntese** mostra o que as páginas têm em comum, e o **Modelo de página** monta o **roteiro de uma landing nova** (seções em ordem, ângulos de copy, o que quase ninguém faz), com frases de referência conferidas e marcadas como "referência, não copie".
- **Redes sociais:** perfis que você acompanha, com uma conta em cada rede, foto, seguidores e **taxa de engajamento** (a mediana das publicações). Compara as redes lado a lado. **Atualizar** busca só o que é novo, com o custo à vista, e **Atualizar sozinho** repete a cada dia, semana, quinzena ou mês (respeita o limite diário).
- **Pessoas e negócios:** etiquetas automáticas que reúnem **tudo de uma pessoa ou de um negócio** (anúncios, buscas, perfis, criativos), com filtro no alto de cada lista e selos nos cartões. Você marca os **favoritos** com uma estrela; quem você acompanha em Redes sociais já entra como favorito.
- **Projetos:** o seletor no alto do menu separa a pesquisa por projeto (por cliente, por nicho). Cada projeto tem os seus dados; as chaves, o limite diário e a aparência são do app inteiro.

### Criar (módulo Criação)

- **Marcas e materiais:** os dados, as cores e os materiais de cada marca.
- **Clonar:** cinco etapas (referência, sua marca, textos, custo e resultado). Você edita os textos sugeridos, vê o custo e autoriza. As imagens saem uma por lâmina, com comparação ao lado da referência, aprovação e download em .zip. O texto é escrito do zero para a sua marca e **o gerador não recebe a imagem original**. Vídeo ainda não clona.
- **Criativos:** tudo o que já foi clonado, com estado, imagens e custo.

### Mapear o funil (módulo Funil)

Digite uma palavra e o **Funil** descobre o caminho que cada concorrente faz o cliente percorrer: **anúncio, página, chamada (checkout, WhatsApp, formulário) e redes**, com a prova (print, links, preço, anúncios no ar) e uma comparação dos padrões. Ele encadeia as etapas da Pesquisa com o custo total à vista antes de começar. **Nunca compra, nunca preenche formulário e nunca abre página de pagamento.**

### Controle

- **Custos:** gasto de hoje e do mês, por serviço e por etapa, e o **limite diário**, que a fila respeita sozinha.
- **Configurações:** chaves (cifradas, nunca mostradas de novo), aparência (tema claro, escuro ou do sistema, cor de destaque) e a **marca própria** do app (nome e logo).
- **Idiomas:** português, inglês e espanhol, nas telas, nas mensagens e nos guias de instalação. A IA escreve no idioma do app, num idioma fixo ou no da referência.

## Quanto custa usar

O app é seu, mas os serviços que ele usa são cobrados por quem os fornece, **na sua conta**, com as suas chaves. Antes de cada gasto o app mostra a estimativa, e o limite diário (`ORCAMENTO_USD_DIA`, padrão US$ 1, mudável em Custos) pausa a fila quando o dia estoura.

Valores **medidos em uso real em 3, 4 e 5 de outubro de 2026** (variam com o serviço e o conteúdo):

| O quê | Custo medido |
|---|---|
| Pedido de 10 anúncios por palavra (coleta) | US$ 0,058 |
| Ler um anúncio por IA | US$ 0,0055 (imagem) a 0,011 (vídeo) |
| Busca no Google, 30 resultados com anúncios pagos | US$ 0,034 |
| Varrer uma página (texto, links e print) | de US$ 0,0066 a 0,0097 |
| Ler uma página a fundo (texto e print) | US$ 0,0043 |
| Síntese de 12 páginas | US$ 0,043 |
| Modelo de página (roteiro de landing) | US$ 0,06 |
| Cada publicação de um perfil de Instagram | US$ 0,0027 (coleta) mais a leitura por IA |
| Imagem de um criativo clonado (padrão 4:5) | US$ 0,0685 |

O Apify **fecha a conta alguns minutos depois** da coleta: o app confere de novo e corrige o valor registrado.

## O que já foi testado ao vivo e o que não

| Funcionalidade | Estado |
|---|---|
| Anúncios por palavra, perfil do Instagram, busca no Google, varredura, leitura com print, síntese e Modelo de página | **testados ao vivo** com dados reais |
| Clonar com geração de imagem pelo OpenRouter | **testado ao vivo** |
| Anúncios por site, perfis de TikTok, Facebook e YouTube, país diferente de Brasil na Meta, gerador de imagem izi, módulo Funil | código pronto e testado com resposta simulada, **ainda não visto ao vivo** |
| Traduções em inglês e espanhol | revisadas por máquina, **sem revisão de falante nativo** |

Limites conhecidos: vídeo acima de 14 MB não é lido pela IA; o YouTube traz títulos, números e capas, mas a IA não lê o vídeo; páginas varridas antes de existir o print ficam sem print até uma nova coleta.

## Rodar

Requisitos: Node 22 ou superior, pnpm e Docker.

```bash
pnpm install
pnpm db:subir
pnpm dev:all
```

A tela abre em `http://localhost:5310` e a API em `http://127.0.0.1:3310/api`. O banco usa a porta 5433. Abra **Configurações** e cole as suas chaves.

Outros comandos: `pnpm test`, `pnpm typecheck`, `pnpm lint`.

### Testar sem gastar nada

Os testes de integração passam pela API e pelo banco de verdade, com o Apify, o OpenRouter e o Jev de mentira. Eles usam um banco só deles (e apagam as tabelas a cada teste, por isso recusam qualquer outro nome de banco):

```bash
docker exec clonador-postgres psql -U clonador -d postgres -c "create database clonador_teste_int"
TESTE_BANCO=1 DATABASE_URL=postgres://clonador:clonador@localhost:5433/clonador_teste_int pnpm --filter server test
```

## Chaves

Quem instala traz as próprias chaves e as cola em Configurações. A chave guardada pelo app vale primeiro; sem ela, o servidor usa a variável de ambiente equivalente.

| Serviço | Para que serve | Variável alternativa |
|---|---|---|
| OpenRouter | ler vídeo e imagem, escrever textos, sínteses e gerar imagens | `OPENROUTER_API_KEY` (e `OPENROUTER_BASE_URL`, `OPENROUTER_MODELO_LEITURA`, `OPENROUTER_MODELO_SINTESE`) |
| Apify | coletar publicações, anúncios, páginas e buscas do Google | `APIFY_TOKEN` |
| Jev (opcional) | classificar e rotular cada anúncio, página e publicação | `TYPESAFE_API_KEY` |
| izi (opcional) | gerar imagens pelo izi, em vez do OpenRouter | configurado em Configurações |

A chave que protege o cofre fica em `storage/.chave-mestra` (ou em `CHAVE_MESTRA`). **Faça backup dela junto com o banco**: sem ela, as chaves salvas precisam ser coladas de novo.

## Segurança e privacidade

- **Tudo roda na sua máquina.** O banco, as imagens, os prints de página e as chaves ficam com você. O servidor só aceita conexões da própria máquina (`HOST=127.0.0.1`). Não há login na primeira versão: **não exponha o servidor na internet.**
- As chaves são guardadas cifradas (AES-256-GCM) e o app só diz se existem, nunca o valor.
- Vídeos e imagens vão ao OpenRouter só dentro do pedido de leitura. A mídia só é baixada de endereços conhecidos de Instagram, Facebook, TikTok, YouTube e Apify, com cada redirecionamento conferido e teto de tamanho.
- O app **nunca compra, nunca preenche formulário e nunca abre página de pagamento** de terceiros.

## Módulos

O produto se divide em um **núcleo** (fila, cofre de chaves, custos, Configurações, menu) e **módulos** que se encaixam nele. Cada módulo vem num zip que espelha as pastas do projeto, com um guia de instalação gerado.

| Módulo | O que traz | Precisa de |
|---|---|---|
| Pesquisa (base) | Novo pedido, Anúncios, Google, Redes sociais, Pessoas e negócios | nada |
| Criação | Criativos, Marcas e materiais, clonar peça | Pesquisa |
| Funil | o mapa do funil dos concorrentes de uma palavra | Pesquisa |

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

Um módulo é dono de cinco lugares: `modulos/<id>.json` (manifesto), `modulos/arquivos/<id>.json` (lista de arquivos com impressão digital), `apps/server/src/modulos/<id>/`, `apps/web/src/modulos/<id>/` e `docs/modulos/<id>/`. Instalar nunca edita um arquivo do núcleo: o servidor descobre a pasta do módulo ao ligar e a tela descobre o `index.tsx` dele ao carregar. Onde um módulo precisa de outro, o núcleo deixa um **encaixe** que o outro preenche. O teste `src/fronteiras.test.ts` falha se o núcleo importar um módulo, ou se um módulo importar outro que não declarou em `depende`.

## Estrutura

```
apps/web        tela (React, Vite, Tailwind, shadcn/ui)
apps/server     API, fila de tarefas e provedores (Hono, Postgres, Drizzle)
modulos/        manifesto de cada módulo (e, em modulos/arquivos/, a lista dos arquivos dele)
docs/           decisões do produto, guias de cada módulo e desenhos (docs/superpowers/specs)
storage/        vídeos, imagens e prints baixados (fora do Git; mídia de terceiros fica só na sua máquina)
```

Em `apps/server/src` (núcleo): `db/schema.ts` (tabelas do núcleo), `queue.ts` (fila feita com uma tabela, com espera crescente nas falhas passageiras), `segredos.ts` e `crypto.ts` (o cofre de chaves), `modulos.ts`, `migrador.ts` e `servicos.ts` (carregam os módulos pela ordem das dependências, aplicam as migrações SQL de cada um e deixam um módulo oferecer um serviço a outro sem importá-lo), `projeto-atual.ts` (o projeto em que cada requisição e cada tarefa roda) e `routes/api.ts`.

Em `apps/server/src/modulos/<id>`: `routes/` (rotas), `jobs/` (tarefas da fila), `providers/` (cada serviço externo numa peça separada), `migracoes/` (SQL numerado) e `schema.ts`. Para criar uma migração nova num módulo, escreva o próximo arquivo `NNNN_nome.sql` na pasta `migracoes/` dele. Nunca edite uma migração que já foi aplicada.

## Portas

O Clonador usa **5310** (tela), **3310** (API) e **5433** (banco), escolhidas para não esbarrar nos outros projetos da máquina. Se uma delas estiver ocupada, o programa para e avisa, em vez de pular para outra porta.

## Documentação

- [docs/DECISOES.md](docs/DECISOES.md): as decisões de produto e de tecnologia, com o que foi medido e o que deu errado.
- [docs/modulos/IDIOMAS.md](docs/modulos/IDIOMAS.md): como traduzir um módulo.
- `docs/modulos/<id>/`: o guia de instalação de cada módulo.
- `docs/superpowers/specs/`: o desenho de cada funcionalidade grande.

## Licença

Veja [LICENCA.md](LICENCA.md) (português) e [LICENSE.md](LICENSE.md) (English). **São rascunhos, ainda sem revisão jurídica.**
