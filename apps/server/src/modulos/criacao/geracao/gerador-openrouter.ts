import { readFile } from "node:fs/promises"
import { t } from "../../../i18n"
import { tipoDaImagem } from "../../../imagem"
import { caminhoSeguro } from "../../../midia"
import { gerarImagem } from "../../../providers/openrouter"
import { obterSegredo } from "../../../segredos"
import type { Gerador, NivelInfo } from "./geradores"
import { custoDaImagem, NIVEIS_OPENROUTER, USD_ENTRADA_POR_IMAGEM } from "./niveis"

/** Os níveis com rótulo e descrição no idioma de agora: monta a lista a cada leitura, nunca guarda o texto. */
function niveis(): NivelInfo[] {
  const nivel = (id: keyof typeof NIVEIS_OPENROUTER, rotulo: string, descricao: string): NivelInfo => ({
    id,
    rotulo,
    descricao,
    modelo: NIVEIS_OPENROUTER[id].modelo,
    custoPorImagem: NIVEIS_OPENROUTER[id].usdPorImagem + USD_ENTRADA_POR_IMAGEM,
    sugerido: id === "padrao",
  })
  return [
    nivel("economico", t("criacao.nivel.economico.rotulo"), t("criacao.nivel.economico.descricao")),
    nivel("padrao", t("criacao.nivel.padrao.rotulo"), t("criacao.nivel.padrao.descricao")),
    nivel("pro", t("criacao.nivel.pro.rotulo"), t("criacao.nivel.pro.descricao")),
  ]
}

export const geradorOpenRouter: Gerador = {
  id: "openrouter",
  nome: "OpenRouter",
  unidade: "usd",
  get niveis() {
    return niveis()
  },
  nivelPadrao: "padrao",

  async situacao() {
    return (await obterSegredo("openrouter"))
      ? { configurado: true }
      : { configurado: false, motivo: t("criacao.gerador.faltaChaveOpenRouter") }
  },

  async gerar(e) {
    const nivel = NIVEIS_OPENROUTER[e.nivel as keyof typeof NIVEIS_OPENROUTER]
    if (!nivel) throw new Error(t("criacao.openrouter.nivelDesconhecido", { nivel: e.nivel }))
    const conteudo: Record<string, unknown>[] = []
    for (const ref of e.referencias) {
      const bytes = await readFile(caminhoSeguro(ref.caminho))
      const mime = tipoDaImagem(bytes)
      if (!mime) throw new Error(t("criacao.openrouter.arquivoNaoImagem", { rotulo: ref.rotulo }))
      conteudo.push({ type: "text", text: `${ref.rotulo}:` }, { type: "image_url", image_url: { url: `data:${mime};base64,${bytes.toString("base64")}` } })
    }
    conteudo.push({ type: "text", text: e.prompt })
    const r = await gerarImagem({ modelo: nivel.modelo, conteudo, proporcao: e.proporcao })
    return {
      bytes: r.bytes,
      mime: r.mime,
      modelo: nivel.modelo,
      tokensEntrada: r.tokensEntrada,
      // O valor que o OpenRouter cobrou vence a estimativa.
      custo: r.usd ?? custoDaImagem(nivel.modelo, nivel.usdPorImagem, r.tokensEntrada),
    }
  },
}
