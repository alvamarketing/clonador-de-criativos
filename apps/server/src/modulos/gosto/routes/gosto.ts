import { zValidator } from "@hono/zod-validator"
import { Hono } from "hono"
import { bodyLimit } from "hono/body-limit"
import { HTTPException } from "hono/http-exception"
import { z } from "zod"
import { t } from "../../../i18n"
import { acompanharContas } from "../acompanhar"
import { ESCOPOS, estimarClassificacao, estimarSeguidores, pedirClassificacao, pedirSeguidores } from "../acoes"
import { filtrarContas, FILTROS_DE_CLASSE, ordenarContas, ORDENS } from "../contas"
import { aceitarSugestoes, analisarGosto, apagarTudo, decidirConta, estadoDoGosto, itensDaConta, itensDaEtiqueta, listarContas } from "../dados"
import { obterEtiqueta } from "../../pesquisa/etiquetas"
import { ErroDeImportacao, importarZip } from "../importacao"
import { ExcessoNaImportacao, LIMITES_DA_IMPORTACAO } from "../importar"
import { ErroDeZip, LIMITES } from "../zip"

export const rotasGosto = new Hono()

// O validador do Hono lança uma HTTPException 400 quando o corpo não é JSON, e o tratador de erros do núcleo a transforma em 500.
// Aqui, dentro do módulo, o pedido torto vira 400 em português (qualquer outro erro segue para o núcleo como sempre).
rotasGosto.onError((erro, c) => {
  if (erro instanceof HTTPException && erro.status === 400) return c.json({ erro: t("gosto.corpoInvalido") }, 400)
  throw erro
})

/** O corpo de um upload tem, além do arquivo, as divisórias do multipart: uma folga pequena evita recusar um arquivo no limite. */
const FOLGA_DO_CORPO_BYTES = 1024 * 1024

const corpoInvalido = (r: { success: boolean }, c: { json: (corpo: unknown, status: 400) => Response }) => (r.success ? undefined : c.json({ erro: t("gosto.corpoInvalido") }, 400))
/** O mesmo gancho, com a mensagem que diz o que a rota de acompanhar aceita. */
const corpoDeAcompanharInvalido = (r: { success: boolean }, c: { json: (corpo: unknown, status: 400) => Response }) => (r.success ? undefined : c.json({ erro: t("gosto.acompanhar.corpoInvalido") }, 400))

const idParam = z.object({ id: z.string().uuid() })
const booleano = (padrao: "true" | "false") => z.enum(["true", "false"]).default(padrao).transform((v) => v === "true")

// ---- importar -------------------------------------------------------------------------------------------------------------------

/** A recusa de uma importação, em português claro: o que houve e o que a pessoa faz. */
function recusaDaImportacao(e: unknown): { status: 400 | 413; erro: string } | null {
  if (e instanceof ErroDeZip) {
    if (e.codigo === "grande_demais") return { status: 413, erro: t("gosto.importar.grandeDemais") }
    if (e.codigo === "zip64") return { status: 400, erro: t("gosto.importar.zip64") }
    if (e.codigo === "nao_e_zip") return { status: 400, erro: t("gosto.importar.naoEhZip") }
    if (e.codigo === "caminho_suspeito") return { status: 400, erro: t("gosto.importar.caminhoSuspeito") }
    return { status: 400, erro: t("gosto.importar.zipIlegivel") }
  }
  if (e instanceof ExcessoNaImportacao) {
    return { status: 413, erro: t(e.limite === "itens" ? "gosto.importar.itensDemais" : "gosto.importar.contasDemais", { max: LIMITES_DA_IMPORTACAO[e.limite] }) }
  }
  if (e instanceof ErroDeImportacao) {
    if (e.codigo === "html") return { status: 400, erro: t("gosto.importar.html") }
    if (e.codigo === "sem_atividade") return { status: 400, erro: t("gosto.importar.semAtividade") }
    if (e.codigo === "formato_antigo") return { status: 400, erro: t("gosto.importar.formatoAntigo") }
    return { status: 400, erro: t("gosto.importar.semInteracoes") }
  }
  return null
}

rotasGosto.post(
  "/gosto/importar",
  (c, next) => bodyLimit({ maxSize: LIMITES.arquivoBytes + FOLGA_DO_CORPO_BYTES, onError: (ctx) => ctx.json({ erro: t("gosto.importar.grandeDemais") }, 413) })(c, next),
  async (c) => {
    let arquivo: unknown
    try {
      arquivo = (await c.req.parseBody())["arquivo"]
    } catch {
      return c.json({ erro: t("gosto.importar.semArquivo") }, 400)
    }
    if (!(arquivo instanceof File)) return c.json({ erro: t("gosto.importar.semArquivo") }, 400)
    if (arquivo.size > LIMITES.arquivoBytes) return c.json({ erro: t("gosto.importar.grandeDemais") }, 413)
    try {
      return c.json(await importarZip(Buffer.from(await arquivo.arrayBuffer()), arquivo.name))
    } catch (e) {
      const recusa = recusaDaImportacao(e)
      if (!recusa) throw e
      return c.json({ erro: recusa.erro }, recusa.status)
    }
  },
)

// ---- estado, contas e decisões ----------------------------------------------------------------------------------------------------

rotasGosto.get("/gosto/estado", async (c) => c.json(await estadoDoGosto()))

const consultaContas = z.object({
  ordem: z.enum(ORDENS).default("seguidores"),
  classe: z.enum(FILTROS_DE_CLASSE).default("todas"),
  q: z.string().trim().max(200).optional(),
  // Pedir mais que o máximo vale o máximo, em vez de erro.
  limite: z.coerce.number().int().min(1).default(500).transform((n) => Math.min(n, 1000)),
})

rotasGosto.get("/gosto/contas", zValidator("query", consultaContas, corpoInvalido), async (c) => {
  const { ordem, classe, q, limite } = c.req.valid("query")
  const filtradas = filtrarContas(await listarContas(), { classe, q })
  return c.json({ contas: ordenarContas(filtradas, ordem).slice(0, limite), total: filtradas.length })
})

const corpoDecisao = z.object({ decisao: z.enum(["interesse", "relacao", "ignorar"]).nullable() })

rotasGosto.patch("/gosto/contas/:id", zValidator("param", idParam, corpoInvalido), zValidator("json", corpoDecisao, corpoInvalido), async (c) => {
  const conta = await decidirConta(c.req.valid("param").id, c.req.valid("json").decisao)
  // Conta de outro projeto é "não encontrada", igual a um id que não existe: nunca se revela que existe lá.
  if (!conta) return c.json({ erro: t("gosto.contaNaoEncontrada") }, 404)
  return c.json(conta)
})

// O que a pessoa viu, curtiu e salvou desta conta. Só lê o que já está guardado: não chama serviço nenhum e não gasta.
rotasGosto.get("/gosto/contas/:id/itens", zValidator("param", idParam, corpoInvalido), async (c) => {
  const itens = await itensDaConta(c.req.valid("param").id)
  // Conta de outro projeto é "não encontrada", igual a um id que não existe.
  if (!itens) return c.json({ erro: t("gosto.contaNaoEncontrada") }, 404)
  return c.json(itens)
})

// O mesmo, a partir de uma pessoa ou negócio da Pesquisa (a página dele em Pessoas e negócios). Sem conta no Meu gosto, o corpo é nulo.
rotasGosto.get("/gosto/etiquetas/:id/itens", zValidator("param", idParam, corpoInvalido), async (c) => {
  const { id } = c.req.valid("param")
  // Etiqueta de outro projeto é "não encontrada", igual a um id que não existe.
  if (!(await obterEtiqueta(id))) return c.json({ erro: t("gosto.etiquetaNaoEncontrada") }, 404)
  return c.json(await itensDaEtiqueta(id))
})

rotasGosto.post("/gosto/contas/decisao", zValidator("json", z.object({ aceitarSugestoes: z.literal(true) }), corpoInvalido), async (c) => c.json({ alteradas: await aceitarSugestoes() }))

// ---- acompanhar (manda para Pessoas e negócios e Redes sociais, sem coleta e sem gasto) ----------------------------------------------

// Ou uma lista de contas, ou todas as de Interesse. As duas ao mesmo tempo, ou nenhuma, é pedido inválido.
const corpoAcompanhar = z.union([z.strictObject({ ids: z.array(z.string().uuid()).min(1).max(500) }), z.strictObject({ classe: z.literal("interesse") })])

rotasGosto.post("/gosto/contas/acompanhar", zValidator("json", corpoAcompanhar, corpoDeAcompanharInvalido), async (c) => c.json(await acompanharContas(c.req.valid("json"))))

// ---- seguidores (Apify) -----------------------------------------------------------------------------------------------------------

const escopoDeSeguidores = z.enum(ESCOPOS)

rotasGosto.get("/gosto/seguidores/estimativa", zValidator("query", z.object({ escopo: escopoDeSeguidores.default("recorrentes") }), corpoInvalido), async (c) =>
  c.json(await estimarSeguidores(c.req.valid("query").escopo)),
)

rotasGosto.post("/gosto/seguidores", zValidator("json", z.object({ escopo: escopoDeSeguidores }), corpoInvalido), async (c) => {
  const r = await pedirSeguidores(c.req.valid("json").escopo)
  if (!r.ok) return c.json({ erro: r.erro }, r.status)
  return c.json({ tarefas: r.tarefas }, 202)
})

// ---- classificação (Jev) ----------------------------------------------------------------------------------------------------------

rotasGosto.get("/gosto/classificacao/estimativa", async (c) => c.json(await estimarClassificacao()))

rotasGosto.post("/gosto/classificacao", async (c) => {
  const r = await pedirClassificacao()
  if (!r.ok) return c.json({ erro: r.erro }, r.status)
  return c.json({ tarefas: r.tarefas }, 202)
})

// ---- análise e apagar -------------------------------------------------------------------------------------------------------------

rotasGosto.get("/gosto/analise", zValidator("query", z.object({ incluirSemDecisao: booleano("true") }), corpoInvalido), async (c) =>
  c.json(await analisarGosto(c.req.valid("query").incluirSemDecisao)),
)

/** Apaga tudo o que o módulo guarda deste projeto: importações, contas e itens. */
rotasGosto.delete("/gosto", async (c) => {
  await apagarTudo()
  return c.json({ ok: true })
})
