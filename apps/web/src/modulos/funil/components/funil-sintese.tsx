import { AlertTriangle, Info, LoaderCircle } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { fmtData } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { Bloco } from "@/modulos/pesquisa/components/google-sintese"
import { ChipDePagina } from "@/modulos/pesquisa/components/google-chip-pagina"
import { colunaDoCitado, numerosCitaveis, sinteseVazia } from "../lib/sintese"
import type { FunilDetalhe } from "../lib/types"
import { ResumoExecutivoBloco } from "./funil-resumo"

/**
 * A comparação dos funis no topo: o que se repete e o que quase ninguém faz. Cada achado cita os concorrentes que o sustentam,
 * como chips "#2 domínio" que rolam até a coluna do concorrente. No modo Pessoa vem antes o resumo executivo (o lead, os argumentos, as
 * quebras de objeção, as estruturas de anúncio e de página e o caminho), e os concorrentes são as ofertas. Sem comparação pronta, só diz o
 * que está acontecendo (ou nada).
 */
export function FunilSintese({
  detalhe,
  aoIrParaColuna,
}: {
  detalhe: FunilDetalhe
  aoIrParaColuna: (coluna: number) => void
}) {
  const { sintese, funil } = detalhe
  const ehPessoa = funil.modo === "pessoa"
  if (!sintese) {
    if (funil.sinteseStatus === "gerando")
      return (
        <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>
          {ehPessoa
            ? t("funil.sintese.gerandoPessoa")
            : t("funil.sintese.gerando")}
        </Aviso>
      )
    if (funil.sinteseStatus === "falhou")
      return (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
          {ehPessoa
            ? t("funil.sintese.falhouPessoa")
            : t("funil.sintese.falhou")}
        </Aviso>
      )
    if (funil.sinteseStatus === "pulada")
      return (
        <Aviso icone={<Info className="size-4" />}>
          {ehPessoa
            ? t("funil.sintese.puladaPessoa")
            : t("funil.sintese.pulada")}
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
  const vazia = sinteseVazia(sintese)
  const paginas = numerosCitaveis(sintese)

  return (
    <section aria-labelledby="funil-sintese" className="space-y-5">
      <div className="space-y-2">
        <h2 id="funil-sintese" className="text-lg font-medium">
          {ehPessoa
            ? t("funil.sintese.tituloPessoa")
            : t("funil.sintese.titulo")}
        </h2>
        <p className="text-xs text-muted-foreground">
          {t("funil.sintese.feitaPor", {
            modelo: sintese.modelo,
            data: fmtData(sintese.geradaEm),
          })}
        </p>
        <Aviso icone={<Info className="size-4" />}>
          {ehPessoa
            ? t("funil.sintese.indicioPessoa")
            : t("funil.sintese.indicio")}
        </Aviso>
      </div>
      {vazia && (
        <p className="text-sm text-muted-foreground">
          {ehPessoa ? t("funil.sintese.vaziaPessoa") : t("funil.sintese.vazia")}
        </p>
      )}
      {ehPessoa && sintese.resumo && (
        <ResumoExecutivoBloco
          resumo={sintese.resumo}
          citar={citar}
          paginas={paginas}
        />
      )}
      <Bloco
        titulo={
          ehPessoa
            ? t("funil.sintese.padroesPessoa")
            : t("funil.sintese.padroes")
        }
        nota={
          ehPessoa
            ? t("funil.sintese.padroesNotaPessoa")
            : funil.modo === "anuncios"
              ? t("funil.sintese.padroesNotaAnuncios")
              : t("funil.sintese.padroesNota")
        }
        achados={sintese.padroes}
        citar={citar}
        paginas={paginas}
      />
      <Bloco
        titulo={
          ehPessoa
            ? t("funil.sintese.diferenciaisPessoa")
            : t("funil.sintese.diferenciais")
        }
        nota={t("funil.sintese.diferenciaisNota")}
        selo={t("funil.sintese.hipotese")}
        achados={sintese.diferenciais}
        citar={citar}
        paginas={paginas}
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
