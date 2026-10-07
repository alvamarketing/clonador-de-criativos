import { AlertTriangle, Info, LoaderCircle } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { fmtData } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { Bloco } from "@/modulos/pesquisa/components/google-sintese"
import { ChipDePagina } from "@/modulos/pesquisa/components/google-chip-pagina"
import { colunaDoCitado, numerosCitaveis } from "../lib/sintese"
import type { FunilDetalhe } from "../lib/types"

/**
 * A comparação dos funis no topo: o que se repete e o que quase ninguém faz. Cada achado cita os concorrentes que o sustentam,
 * como chips "#2 domínio" que rolam até a coluna do concorrente. Sem comparação pronta, só diz o que está acontecendo (ou nada).
 */
export function FunilSintese({
  detalhe,
  aoIrParaColuna,
}: {
  detalhe: FunilDetalhe
  aoIrParaColuna: (coluna: number) => void
}) {
  const { sintese, funil } = detalhe
  if (!sintese) {
    if (funil.sinteseStatus === "gerando")
      return (
        <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>
          {t("funil.sintese.gerando")}
        </Aviso>
      )
    if (funil.sinteseStatus === "falhou")
      return (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
          {t("funil.sintese.falhou")}
        </Aviso>
      )
    if (funil.sinteseStatus === "pulada")
      return (
        <Aviso icone={<Info className="size-4" />}>
          {t("funil.sintese.pulada")}
        </Aviso>
      )
    return null
  }

  const concorrentes = detalhe.concorrentes
  const citar = (n: number) => {
    const citado = sintese.concorrentes.find((c) => c.indice === n)
    if (!citado) return null
    const coluna = colunaDoCitado(citado, concorrentes)
    if (coluna === null)
      return (
        <span
          key={n}
          className="rounded-full border px-2 py-0.5 text-xs text-muted-foreground tabular-nums"
        >
          #{citado.indice} {citado.dominio}
        </span>
      )
    return (
      <ChipDePagina
        key={n}
        posicao={coluna}
        dominio={citado.dominio}
        aoAbrir={aoIrParaColuna}
      />
    )
  }
  const vazia = sintese.padroes.length + sintese.diferenciais.length === 0

  return (
    <section aria-labelledby="funil-sintese" className="space-y-5">
      <div className="space-y-2">
        <h2 id="funil-sintese" className="text-lg font-medium">
          {t("funil.sintese.titulo")}
        </h2>
        <p className="text-xs text-muted-foreground">
          {t("funil.sintese.feitaPor", {
            modelo: sintese.modelo,
            data: fmtData(sintese.geradaEm),
          })}
        </p>
        <Aviso icone={<Info className="size-4" />}>
          {t("funil.sintese.indicio")}
        </Aviso>
      </div>
      {vazia && (
        <p className="text-sm text-muted-foreground">
          {t("funil.sintese.vazia")}
        </p>
      )}
      <Bloco
        titulo={t("funil.sintese.padroes")}
        nota={
          funil.modo === "anuncios"
            ? t("funil.sintese.padroesNotaAnuncios")
            : t("funil.sintese.padroesNota")
        }
        achados={sintese.padroes}
        citar={citar}
        paginas={numerosCitaveis(sintese)}
      />
      <Bloco
        titulo={t("funil.sintese.diferenciais")}
        nota={t("funil.sintese.diferenciaisNota")}
        selo={t("funil.sintese.hipotese")}
        achados={sintese.diferenciais}
        citar={citar}
        paginas={numerosCitaveis(sintese)}
      />
      {sintese.ressalvas.length > 0 && (
        <Aviso icone={<Info className="size-4" />}>
          <p className="font-medium text-foreground">
            {t("funil.sintese.ressalvas")}
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {sintese.ressalvas.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </Aviso>
      )}
    </section>
  )
}
