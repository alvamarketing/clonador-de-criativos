import { iniciarColeta, iniciarPerfil, USD_POR_PERFIL, USD_POR_PUBLICACAO } from "../providers/apify-instagram"
import { limparUsuario, normalizarLinhas } from "../coleta"
import type { DadosDaConta, Rede } from "./tipos"
import { arredondar, caminho, contagemTexto, endereco, texto } from "./util"

/** Medido: um Reel de 30 s custa cerca de US$ 0,010 na leitura e US$ 0,0004 no Jev; imagem e carrossel, cerca de US$ 0,0055. Metade das publicações costuma ser vídeo. */
const USD_LEITURA_POR_PUBLICACAO = 0.5 * 0.011 + 0.5 * 0.0055

function normalizarConta(linhas: unknown[]): DadosDaConta {
  const r = (linhas.find((l) => typeof l === "object" && l !== null) ?? {}) as Record<string, unknown>
  return {
    nome: texto(r.fullName).trim() || null,
    fotoUrl: endereco(r.profilePicUrlHD) ?? endereco(r.profilePicUrl),
    seguidores: contagemTexto(r.followersCount),
  }
}

export const instagram: Rede = {
  id: "instagram",
  limparUsuario,
  urlDoPerfil: (usuario) => `https://www.instagram.com/${usuario}/`,
  usdConta: USD_POR_PERFIL,
  leVideos: true,
  estimar(limite) {
    const coletaUsd = arredondar(limite * USD_POR_PUBLICACAO + 0.001 + USD_POR_PERFIL)
    const leituraUsd = arredondar(limite * USD_LEITURA_POR_PUBLICACAO)
    return { coletaUsd, leituraUsd, totalUsd: arredondar(coletaUsd + leituraUsd) }
  },
  iniciar: (o) => iniciarColeta({ usuario: o.usuario, limite: o.limite, tetoUsd: o.tetoUsd, desde: o.desde }),
  iniciarConta: iniciarPerfil,
  normalizar(linhas) {
    const publicacoes = normalizarLinhas(linhas)
    const nome = publicacoes.find((p) => p.nomeDoDono)?.nomeDoDono ?? null
    return { publicacoes, conta: { nome, fotoUrl: null, seguidores: null }, erros: linhas.map((l) => texto(caminho(l, "error"))).filter(Boolean) }
  },
  normalizarConta,
}
