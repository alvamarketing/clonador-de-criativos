import { useEffect, useMemo, useRef, useState } from "react"
import { idiomaAtual, localeAtual, t } from "@/lib/i18n"
import { fmtUsdFino } from "./custo-formato"

const DIAS = 14
const ALTURA = 224
const MARGEM = { topo: 22, base: 28, esq: 42, dir: 8 }
const UM_DIA = 86_400_000

interface Dia {
  dia: string
  usd: number
}

/** AAAA-MM-DD vira dd/mm (mm/dd em inglês) sem passar por Date, para o fuso do navegador não mexer na data. */
const curto = (dia: string) =>
  idiomaAtual() === "en"
    ? `${dia.slice(5, 7)}/${dia.slice(8, 10)}`
    : `${dia.slice(8, 10)}/${dia.slice(5, 7)}`

/** Os 14 dias que terminam em `fim`, com zero onde não houve gasto. O servidor conta o dia em UTC, e esta conta também. */
function ultimosDias(fim: string, porDia: Dia[]): Dia[] {
  const valores = new Map(porDia.map((d) => [d.dia, d.usd]))
  const ultimo = Date.parse(`${fim}T00:00:00Z`)
  return Array.from({ length: DIAS }, (_, i) => {
    const dia = new Date(ultimo - (DIAS - 1 - i) * UM_DIA)
      .toISOString()
      .slice(0, 10)
    return { dia, usd: valores.get(dia) ?? 0 }
  })
}

/** Teto "redondo" para o eixo (1, 2, 5 ou 10 vezes uma potência de dez), com marcas em 0, metade e teto. */
function escala(maior: number) {
  if (maior <= 0) return { teto: 1, marcas: [0, 0.5, 1] }
  const base = 10 ** Math.floor(Math.log10(maior))
  const f = maior / base
  const teto = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * base
  return { teto, marcas: [0, teto / 2, teto] }
}

const rotuloEixo = (n: number) =>
  n.toLocaleString(localeAtual(), { maximumFractionDigits: n < 0.01 ? 4 : 3 })
const rotuloBarra = (n: number) =>
  n.toLocaleString(
    localeAtual(),
    n >= 0.01
      ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
      : { minimumFractionDigits: 4, maximumFractionDigits: 4 }
  )

/**
 * Barras do gasto por dia. O desenho acompanha a largura da caixa (1 unidade do desenho = 1 pixel), então o texto
 * tem sempre o mesmo tamanho, no celular e no computador. Em tela estreita, o eixo mostra uma data sim, outra não.
 */
export function GraficoCustos({
  porDia,
  hoje,
}: {
  porDia: Dia[]
  hoje: string
}) {
  const caixa = useRef<HTMLDivElement>(null)
  const [largura, setLargura] = useState(0)

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const olho = new ResizeObserver(([e]) => {
      if (e) setLargura(Math.floor(e.contentRect.width))
    })
    olho.observe(el)
    return () => olho.disconnect()
  }, [])

  // Se o relógio do navegador estiver atrasado em relação ao servidor, o dia mais novo dos dados manda.
  const fim = useMemo(
    () => porDia.reduce((a, d) => (d.dia > a ? d.dia : a), hoje),
    [porDia, hoje]
  )
  const dias = useMemo(() => ultimosDias(fim, porDia), [fim, porDia])
  const maior = Math.max(...dias.map((d) => d.usd))
  const total = dias.reduce((s, d) => s + d.usd, 0)
  const diaMaior = dias.find((d) => d.usd === maior)
  const { teto, marcas } = escala(maior)

  const areaL = largura - MARGEM.esq - MARGEM.dir
  const areaA = ALTURA - MARGEM.topo - MARGEM.base
  const faixa = areaL / DIAS
  const larguraBarra = Math.max(6, Math.min(28, faixa * 0.62))
  const passoEixo = faixa >= 36 ? 1 : faixa >= 17 ? 2 : 3
  const yDe = (v: number) => MARGEM.topo + areaA * (1 - v / teto)
  const resumo =
    total > 0 && diaMaior
      ? t("nucleo.custo.grafico.resumo", {
          total: fmtUsdFino(total),
          dia: curto(diaMaior.dia),
          valor: fmtUsdFino(diaMaior.usd),
        })
      : t("nucleo.custo.grafico.resumoVazio")

  return (
    <div className="space-y-3">
      <div ref={caixa} className="w-full">
        {largura > 0 ? (
          <svg
            width={largura}
            height={ALTURA}
            viewBox={`0 0 ${largura} ${ALTURA}`}
            role="img"
            aria-label={resumo}
            fill="none"
            className="block"
          >
            {marcas.map((m) => (
              <g key={m}>
                <line
                  x1={MARGEM.esq}
                  x2={largura - MARGEM.dir}
                  y1={yDe(m)}
                  y2={yDe(m)}
                  fill="none"
                  className={
                    m === 0 ? "stroke-muted-foreground/40" : "stroke-border"
                  }
                  strokeWidth={1}
                />
                <text
                  x={MARGEM.esq - 7}
                  y={yDe(m) + 3.5}
                  textAnchor="end"
                  fontSize={10.5}
                  className="fill-muted-foreground tabular-nums"
                >
                  {rotuloEixo(m)}
                </text>
              </g>
            ))}

            {dias.map((d, i) => {
              const x = MARGEM.esq + i * faixa + (faixa - larguraBarra) / 2
              const altura = d.usd > 0 ? Math.max(2, (d.usd / teto) * areaA) : 0
              const ehHoje = d.dia === fim && fim === hoje
              const rotular =
                d.usd > 0 &&
                d.usd >= maior * 0.8 &&
                (faixa >= 30 || d.usd === maior)
              const mostrarData = (DIAS - 1 - i) % passoEixo === 0
              return (
                <g key={d.dia}>
                  <title>
                    {d.usd > 0
                      ? t("nucleo.custo.grafico.diaComGasto", {
                          dia: curto(d.dia),
                          valor: fmtUsdFino(d.usd),
                        })
                      : t("nucleo.custo.grafico.diaSemGasto", {
                          dia: curto(d.dia),
                        })}
                  </title>
                  <rect
                    x={x}
                    y={MARGEM.topo}
                    width={larguraBarra}
                    height={areaA}
                    rx={3}
                    className="fill-accent/60"
                  />
                  {altura > 0 && (
                    <rect
                      x={x}
                      y={MARGEM.topo + areaA - altura}
                      width={larguraBarra}
                      height={altura}
                      rx={Math.min(3, altura / 2)}
                      className={ehHoje ? "fill-brand-soft" : "fill-brand"}
                    />
                  )}
                  {rotular && (
                    <text
                      x={x + larguraBarra / 2}
                      y={MARGEM.topo + areaA - altura - 5}
                      textAnchor="middle"
                      fontSize={10.5}
                      className="fill-foreground tabular-nums"
                    >
                      {rotuloBarra(d.usd)}
                    </text>
                  )}
                  {mostrarData && (
                    <text
                      x={x + larguraBarra / 2}
                      y={ALTURA - 8}
                      textAnchor="middle"
                      fontSize={10.5}
                      className={
                        ehHoje
                          ? "fill-foreground tabular-nums"
                          : "fill-muted-foreground tabular-nums"
                      }
                    >
                      {curto(d.dia)}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        ) : (
          <div style={{ height: ALTURA }} />
        )}
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {total > 0 && diaMaior
          ? t("nucleo.custo.grafico.legendaTotal", {
              total: fmtUsdFino(total),
              dia: curto(diaMaior.dia),
              valor: fmtUsdFino(diaMaior.usd),
            })
          : t("nucleo.custo.grafico.legendaVazio")}{" "}
        {t("nucleo.custo.grafico.legendaFixa")}
      </p>
    </div>
  )
}
