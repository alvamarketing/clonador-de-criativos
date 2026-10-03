# Idiomas: como traduzir o app e os módulos

O app fala português (o texto de origem), inglês e espanhol. Cada texto que a pessoa lê vive num dicionário, com uma chave. O núcleo e cada módulo têm os próprios dicionários, e o dicionário de um módulo viaja no zip dele.

O idioma é um ajuste do app inteiro: Configurações, aba Aparência. Na primeira abertura o app parte do idioma do navegador e guarda essa escolha no servidor, para as mensagens do servidor falarem o mesmo idioma da tela.

## Onde moram os textos

| Quem | Tela | Servidor | Prefixo das chaves |
|---|---|---|---|
| Núcleo | `apps/web/src/i18n/{pt,en,es}.ts` | `apps/server/src/i18n/{pt,en,es}.ts` | `nucleo.` |
| Módulo `<id>` | `apps/web/src/modulos/<id>/i18n/{pt,en,es}.ts` | `apps/server/src/modulos/<id>/i18n/{pt,en,es}.ts` | `<id>.` |

Cada arquivo exporta um objeto plano: `export default { "pesquisa.novo.titulo": "Novo pedido" }`. No servidor, cada módulo tem ainda um `i18n/index.ts` que junta os três e é passado em `mensagens` no `index.ts` do módulo. Na tela, o `index.tsx` do módulo passa `mensagens: { pt, en, es }`.

## Como usar

```tsx
import { t } from "@/lib/i18n"            // tela
import { t } from "../../i18n"            // servidor (ajuste o caminho)

t("pesquisa.novo.titulo")                          // texto simples
t("pesquisa.novo.ola", { nome: "Ana" })            // "Olá, {nome}!"
t("pesquisa.anuncios.total", { count: 3 })         // plural: chaves _one e _other
```

- **Plural.** Com `count`, a chave pedida é `base`, e o dicionário traz `base_one` e `base_other` (e `base_zero`, se zero precisar de frase própria). Em português, zero conta como plural: "0 anúncios". Números passados em `count` ou em qualquer valor saem formatados no idioma (1.234 em português, 1,234 em inglês).
- **Texto com marcação** (um link ou um negrito no meio da frase): no dicionário vai `"Sem marcas. <link>Criar uma marca</link>."` e na tela `<Trans chave="criacao.marcas.vazio" componentes={{ link: <Link to="/marcas" /> }} />` (`@/components/trans`). Quem traduz mexe só no texto, e a marcação tem de ser a mesma nos três idiomas.
- **Datas, números e dinheiro** nunca levam "pt-BR" escrito no código. Use `localeAtual()` de `@/lib/i18n`, ou os formatadores `fmtData`, `fmtNum`, `fmtUsd` e `moedaUsd` de `@/lib/analise`.
- **Nunca chame `t` no topo de um arquivo**, fora de uma função: o texto ficaria preso ao idioma de quando o arquivo carregou. Tabela de nomes vira função (`nomeDoFormato(f)`) ou guarda a chave e traduz na hora de desenhar (`t(NOMES[f])`). O menu dos módulos guarda a chave em `texto` e `grupo`; o menu traduz.
- **Trocar o idioma recomeça a tela** inteira, então tudo que é desenhado depois da troca já sai no idioma novo.

## O que não se traduz

Nomes próprios (Instagram, TikTok, Meta, Apify, OpenRouter, Jev), endereços, nomes de variáveis (`OPENROUTER_API_KEY`), comandos, `#RRGGBB` e o que vem pronto de serviços de fora.

## Regras dos textos

- O português é a fonte: o texto que já estava na tela vira o dicionário `pt`, letra por letra.
- Frases curtas, voz direta, sem enfeite. Inglês e espanhol seguem o mesmo tom, e o espanhol trata a pessoa por "tú".
- **Nenhum travessão** (o traço longo e o traço médio) em texto algum. Use vírgula, ponto, dois-pontos ou parênteses.
- Os três idiomas têm as mesmas chaves, os mesmos `{valores}` e a mesma marcação `<tag>`.
- Termos fixos: anúncio = ad / anuncio; criativo = creative / creatividad; concorrente = competitor / competidor; orgânico = organic / orgánico; marca = brand / marca; pedido = request / pedido; lâmina = slide / diapositiva; nota = score / puntuación; chave (de acesso) = key / clave; custo = cost / costo; gancho = hook / gancho; chamada para ação = call to action / llamada a la acción.

## Testes que guardam isso

- `apps/server/src/i18n/tela.test.ts`: dicionários da tela. Falha se faltar chave em inglês ou espanhol, se um `{valor}` ou uma marcação sumir, se o código pedir uma chave que não existe, se uma chave do dicionário não for usada por ninguém, ou se houver travessão.
- `apps/server/src/i18n/completude.test.ts`: o mesmo para as mensagens do servidor.
- Chave montada com `${...}` não é conferida uma a uma: o teste entende o começo dela (`"pesquisa.formato." + f`) e dá todas as chaves com esse começo como usadas.

## Idioma do que a IA escreve

Separado do idioma do app. Em Configurações, Aparência, a pessoa escolhe: o mesmo do app (padrão), um idioma fixo, ou o da referência que está sendo estudada. Os prompts perguntam por `idiomaParaEscrever()` (`apps/server/src/idioma.ts`) e nenhum prompt fixa "português".
