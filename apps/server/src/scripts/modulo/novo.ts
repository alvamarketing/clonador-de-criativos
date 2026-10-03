import { existsSync, mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { modulosInstalados } from "./arquivos"
import { t } from "./mensagens"

function gravar(raiz: string, caminho: string, texto: string, criados: string[]) {
  const destino = join(raiz, caminho)
  mkdirSync(dirname(destino), { recursive: true })
  writeFileSync(destino, texto)
  criados.push(caminho)
}

/** Cria o esqueleto de um módulo novo, que já liga, aparece no menu e passa nos testes de fronteira. */
export function criarModuloNovo(raiz: string, id: string, nome: string, depende: string[]): string[] {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(t("cli.novo.idInvalido", { id }))
  if (id === "arquivos") throw new Error(t("cli.novo.idReservado"))
  if (modulosInstalados(raiz).includes(id) || existsSync(join(raiz, "apps/server/src/modulos", id))) throw new Error(t("cli.novo.jaExiste", { id }))
  for (const d of depende) {
    if (!modulosInstalados(raiz).includes(d)) throw new Error(t("cli.novo.dependenciaAusente", { id, dep: d }))
  }
  const tabela = `${id.replace(/-/g, "_")}_exemplo`
  const criados: string[] = []
  const g = (caminho: string, texto: string) => gravar(raiz, caminho, texto, criados)

  g(
    `modulos/${id}.json`,
    JSON.stringify(
      {
        id,
        nome,
        versao: "0.1.0",
        depende,
        descricao: `Descreva em uma frase o que o módulo ${nome} faz por quem o instala.`,
        chaves: [],
        telas: [nome],
        preenche: [],
        oferece: [],
        // O INSTALAR sai em inglês e em espanhol com estes textos. O que faltar aqui sai em português.
        traducoes: {
          en: { descricao: `Describe in one sentence what the ${nome} module does for whoever installs it.`, telas: [nome] },
          es: { descricao: `Describe en una frase lo que hace el módulo ${nome} para quien lo instala.`, telas: [nome] },
        },
      },
      null,
      2,
    ) + "\n",
  )
  g(
    `apps/server/src/modulos/${id}/index.ts`,
    `import { fileURLToPath } from "node:url"
import { Hono } from "hono"
import { t } from "../../i18n"
import type { ModuloServidor } from "../../modulos"
import { mensagens } from "./i18n"

const rotas = new Hono()

// Toda rota nasce dentro de /api. Comece o caminho pelo id do módulo para não esbarrar nas dos outros.
// Todo texto que a pessoa lê passa por t("${id}.chave"): o dicionário fica na pasta i18n.
rotas.get("/${id}/ola", (c) => c.json({ modulo: "${id}", ok: true, mensagem: t("${id}.ola") }))

/** Módulo ${nome}. */
export const modulo: ModuloServidor = {
  rotas,
  // Funções que a fila executa. A chave é o tipo da tarefa: enfileirar("meu_tipo", { ... }).
  tarefas: {},
  migracoes: fileURLToPath(new URL("./migracoes/", import.meta.url)),
  mensagens,
}
`,
  )
  const dicionario = (idioma: "pt" | "en" | "es", linhas: [string, string][], comentario: string) =>
    `/** ${comentario} */\nexport default {\n${linhas.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n")}\n} satisfies Record<string, string>\n`
  const servidorPt: [string, string][] = [[`${id}.ola`, `O módulo ${nome} respondeu.`]]
  const servidorEn: [string, string][] = [[`${id}.ola`, `The ${nome} module answered.`]]
  const servidorEs: [string, string][] = [[`${id}.ola`, `El módulo ${nome} respondió.`]]
  g(`apps/server/src/modulos/${id}/i18n/pt.ts`, dicionario("pt", servidorPt, `Mensagens do módulo ${nome} no servidor, em português. Chaves começam por "${id}.".`))
  g(`apps/server/src/modulos/${id}/i18n/en.ts`, dicionario("en", servidorEn, `${nome} module server messages, in English.`))
  g(`apps/server/src/modulos/${id}/i18n/es.ts`, dicionario("es", servidorEs, `Mensajes del módulo ${nome} en el servidor, en español.`))
  g(
    `apps/server/src/modulos/${id}/i18n/index.ts`,
    `import type { Mensagens } from "../../../i18n"\nimport en from "./en"\nimport es from "./es"\nimport pt from "./pt"\n\nexport const mensagens: Mensagens = { pt, en, es }\n`,
  )
  g(
    `apps/server/src/modulos/${id}/migracoes/0001_${id}.sql`,
    `-- Tabelas do módulo ${nome}. Cada comando termina com a linha "--> statement-breakpoint", menos o último.
CREATE TABLE "${tabela}" (
\t"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
\t"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
`,
  )
  g(
    `apps/web/src/modulos/${id}/index.tsx`,
    `import { Puzzle } from "lucide-react"
import type { ModuloWeb } from "@/registro-modulos"
import en from "./i18n/en"
import es from "./i18n/es"
import pt from "./i18n/pt"
import { PaginaInicial } from "./pages/inicio"

/** Módulo ${nome}: tela e menu. O núcleo descobre este arquivo sozinho. */
export const modulo: ModuloWeb = {
  id: "${id}",
  nome: ${JSON.stringify(nome)},
  // Menor primeiro. Pesquisa é 10 e Criação é 20.
  ordem: 100,
  rotas: [{ path: "/${id}", elemento: <PaginaInicial /> }],
  // No menu vão chaves de tradução (grupo e texto), não os textos. O menu traduz na hora de desenhar.
  menu: [{ grupo: "${id}.menu.grupo", ordemGrupo: 100, para: "/${id}", texto: "${id}.menu.item", icone: Puzzle }],
  mensagens: { pt, en, es },
}
`,
  )
  g(
    `apps/web/src/modulos/${id}/pages/inicio.tsx`,
    `import { useQuery } from "@tanstack/react-query"
import { PageHeader } from "@/components/page-header"
import { servidor } from "@/lib/api"
import { t } from "@/lib/i18n"

export function PaginaInicial() {
  const resposta = useQuery({ queryKey: ["${id}", "ola"], queryFn: () => servidor<{ ok: boolean }>("/${id}/ola") })
  return (
    <div className="space-y-6">
      <PageHeader eyebrow={t("${id}.inicio.etiqueta")} titulo={t("${id}.menu.item")} descricao={t("${id}.inicio.descricao")} />
      <p className="text-sm text-muted-foreground">
        {resposta.isLoading ? t("${id}.inicio.chamando") : resposta.data?.ok ? t("${id}.inicio.respondeu") : t("${id}.inicio.naoRespondeu")}
      </p>
    </div>
  )
}
`,
  )
  const telaPt: [string, string][] = [
    [`${id}.menu.grupo`, nome],
    [`${id}.menu.item`, nome],
    [`${id}.inicio.etiqueta`, nome.toUpperCase()],
    [`${id}.inicio.descricao`, "Este é o esqueleto do módulo. Troque esta página pela sua."],
    [`${id}.inicio.chamando`, "Chamando o servidor do módulo..."],
    [`${id}.inicio.respondeu`, "O servidor do módulo respondeu."],
    [`${id}.inicio.naoRespondeu`, "O servidor do módulo não respondeu."],
  ]
  const telaEn: [string, string][] = [
    [`${id}.menu.grupo`, nome],
    [`${id}.menu.item`, nome],
    [`${id}.inicio.etiqueta`, nome.toUpperCase()],
    [`${id}.inicio.descricao`, "This is the module skeleton. Replace this page with yours."],
    [`${id}.inicio.chamando`, "Calling the module server..."],
    [`${id}.inicio.respondeu`, "The module server answered."],
    [`${id}.inicio.naoRespondeu`, "The module server did not answer."],
  ]
  const telaEs: [string, string][] = [
    [`${id}.menu.grupo`, nome],
    [`${id}.menu.item`, nome],
    [`${id}.inicio.etiqueta`, nome.toUpperCase()],
    [`${id}.inicio.descricao`, "Este es el esqueleto del módulo. Reemplaza esta página por la tuya."],
    [`${id}.inicio.chamando`, "Llamando al servidor del módulo..."],
    [`${id}.inicio.respondeu`, "El servidor del módulo respondió."],
    [`${id}.inicio.naoRespondeu`, "El servidor del módulo no respondió."],
  ]
  g(`apps/web/src/modulos/${id}/i18n/pt.ts`, dicionario("pt", telaPt, `Textos do módulo ${nome}, em português. Chaves começam por "${id}.".`))
  g(`apps/web/src/modulos/${id}/i18n/en.ts`, dicionario("en", telaEn, `${nome} module texts, in English.`))
  g(`apps/web/src/modulos/${id}/i18n/es.ts`, dicionario("es", telaEs, `Textos del módulo ${nome}, en español.`))
  g(
    `docs/modulos/${id}/README.md`,
    `# Módulo ${nome}

Esqueleto criado por \`pnpm modulo novo ${id}\`. Fica onde o autor do módulo explica o que ele faz.

## Regras que o módulo segue

- Só os arquivos das pastas \`apps/server/src/modulos/${id}/\`, \`apps/web/src/modulos/${id}/\` e \`docs/modulos/${id}/\`, mais \`modulos/${id}.json\`, pertencem ao módulo.
- O módulo nunca edita arquivos do núcleo. Para aparecer no menu, ele exporta \`modulo\` em \`apps/web/src/modulos/${id}/index.tsx\`. Para ter rotas e tarefas no servidor, ele exporta \`modulo\` em \`apps/server/src/modulos/${id}/index.ts\`.
- O módulo só importa outro módulo que estiver em \`depende\` no manifesto. O teste \`pnpm --filter server test src/fronteiras.test.ts\` confere isso.
- Todo texto que a pessoa lê passa por \`t("${id}.chave")\` e mora nos dicionários \`i18n/{pt,en,es}.ts\` (tela e servidor). Veja \`docs/modulos/IDIOMAS.md\`.
- As tabelas novas nascem em \`migracoes/NNNN_nome.sql\`, numeradas em sequência. Nunca edite uma migração que já foi aplicada: crie a próxima.

## Passos para entregar

1. \`pnpm typecheck && pnpm lint && pnpm test\`
2. Suba a versão em \`modulos/${id}.json\`.
3. \`pnpm modulo empacotar ${id}\` gera o zip em \`pacotes/\`, com o guia de instalação em três idiomas (\`INSTALAR.md\`, \`INSTALL.md\` e \`INSTALAR.es.md\`). Para o guia sair em inglês e espanhol, traduza \`descricao\` e \`telas\` em \`traducoes\`, no manifesto \`modulos/${id}.json\`.
4. \`pnpm pacotes:testar\` instala os zips do zero numa pasta vazia e confere tudo.
`,
  )
  return criados
}
