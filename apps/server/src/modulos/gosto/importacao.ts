import { t } from "../../i18n"
import { ceder } from "./ceder"
import { gravarImportacao, type ResultadoDaGravacao } from "./dados"
import { atividadeDoCaminho, ehAtividadeEmHtml, lerAtividade, type Ignorado } from "./importar"
import { extrairEntrada, LIMITES, listarEntradas } from "./zip"

/**
 * Do .zip da exportação ao banco: lista as entradas, extrai só os JSONs de atividade, lê, e grava. O zip nunca é guardado, e o texto
 * dos comentários nunca é gravado (o importador só guarda que comentou, onde e quando).
 */

/** Por que uma importação foi recusada, além dos erros do próprio zip. */
export class ErroDeImportacao extends Error {
  constructor(readonly codigo: "sem_atividade" | "html" | "sem_interacoes" | "formato_antigo") {
    super(codigo)
  }
}

export interface ResultadoDaImportacao extends ResultadoDaGravacao {
  /** O que foi deixado de fora, em palavras, no idioma do app. */
  ignorados: string[]
}

/** O nome do arquivo que a pessoa enviou, sem pasta e com um limite: vai para o histórico de importações. */
export const nomeDoArquivo = (bruto: string): string => (bruto.split(/[\\/]/).pop() ?? "").trim().slice(0, 200) || "exportacao.zip"

export function descreverIgnorados(ignorados: Ignorado[]): string[] {
  return ignorados.map((i) => (i.motivo === "arquivo_ilegivel" ? t("gosto.ignorado.arquivo_ilegivel", { arquivo: i.arquivo ?? "" }) : t(`gosto.ignorado.${i.motivo}`, { count: i.quantidade })))
}

export async function importarZip(zip: Buffer, nome: string): Promise<ResultadoDaImportacao> {
  const entradas = listarEntradas(zip)
  const alvos = entradas.filter((e) => !e.pasta && atividadeDoCaminho(e.caminho) !== null)
  if (alvos.length === 0) throw new ErroDeImportacao(entradas.some((e) => ehAtividadeEmHtml(e.caminho)) ? "html" : "sem_atividade")

  // Um arquivo por vez, devolvendo o controle ao servidor entre eles: descomprimir e ler um JSON grande não deixa o servidor parado.
  const extraidos: { caminho: string; texto: string }[] = []
  let somado = 0
  for (const entrada of alvos) {
    await ceder()
    const dados = extrairEntrada(zip, entrada, Math.min(LIMITES.jsonBytes, LIMITES.totalBytes - somado))
    somado += dados.length
    extraidos.push({ caminho: entrada.caminho, texto: dados.toString("utf8") })
  }
  const leitura = await lerAtividade(extraidos)
  if (leitura.itens.length === 0) throw new ErroDeImportacao(leitura.ignorados.some((i) => i.motivo === "formato_antigo") ? "formato_antigo" : "sem_interacoes")

  const gravado = await gravarImportacao(leitura, { nome: nomeDoArquivo(nome), tamanhoBytes: zip.length })
  return { ...gravado, ignorados: descreverIgnorados(leitura.ignorados) }
}
