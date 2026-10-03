import { readFile } from "node:fs/promises"
import { tipoDaImagem } from "../imagem"
import { caminhoSeguro } from "../midia"
import { gerarImagem } from "../providers/openrouter"
import { obterSegredo } from "../segredos"
import type { Gerador, NivelInfo } from "./geradores"
import { custoDaImagem, NIVEIS_OPENROUTER, USD_ENTRADA_POR_IMAGEM } from "./niveis"

const niveis: NivelInfo[] = (
  Object.entries(NIVEIS_OPENROUTER) as [keyof typeof NIVEIS_OPENROUTER, (typeof NIVEIS_OPENROUTER)[keyof typeof NIVEIS_OPENROUTER]][]
).map(([id, n]) => ({
  id,
  rotulo: n.rotulo,
  descricao: n.descricao,
  modelo: n.modelo,
  custoPorImagem: n.usdPorImagem + USD_ENTRADA_POR_IMAGEM,
  sugerido: id === "padrao",
}))

export const geradorOpenRouter: Gerador = {
  id: "openrouter",
  nome: "OpenRouter",
  unidade: "usd",
  niveis,
  nivelPadrao: "padrao",

  async situacao() {
    return (await obterSegredo("openrouter"))
      ? { configurado: true }
      : { configurado: false, motivo: "Falta a chave do OpenRouter, em Configurações." }
  },

  async gerar(e) {
    const nivel = NIVEIS_OPENROUTER[e.nivel as keyof typeof NIVEIS_OPENROUTER]
    if (!nivel) throw new Error(`nível desconhecido no OpenRouter: ${e.nivel}`)
    const conteudo: Record<string, unknown>[] = []
    for (const ref of e.referencias) {
      const bytes = await readFile(caminhoSeguro(ref.caminho))
      const mime = tipoDaImagem(bytes)
      if (!mime) throw new Error(`o arquivo "${ref.rotulo}" não é uma imagem reconhecida`)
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
