/**
 * Tira o JSON da resposta de um modelo. Aceita com ou sem cerca de código e, se o modelo escreveu uma frase antes ou depois,
 * fica com o trecho entre a primeira "{" e a última "}". Lança erro se não houver JSON válido.
 */
export function jsonDaResposta(resposta: string): unknown {
  const limpo = resposta.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
  try {
    return JSON.parse(limpo)
  } catch {
    const inicio = limpo.indexOf("{")
    const fim = limpo.lastIndexOf("}")
    if (inicio < 0 || fim <= inicio) throw new Error("sem JSON na resposta")
    return JSON.parse(limpo.slice(inicio, fim + 1))
  }
}
