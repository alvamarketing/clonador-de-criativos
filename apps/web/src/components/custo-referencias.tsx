import type { ReactNode } from "react"
import { Check, CircleDashed } from "lucide-react"
import { fmtUsd, moedaUsd } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { fmtLimite, fmtUsdFino } from "./custo-formato"
import { Trans } from "./trans"
import { Badge } from "./ui/badge"

type Selo = "medido" | "estimado"

function SeloCusto({ tipo }: { tipo: Selo }) {
  return tipo === "medido" ? (
    <Badge variant="outline" className="gap-1 text-ok">
      <Check />
      {t("nucleo.custo.ref.medido")}
    </Badge>
  ) : (
    <Badge variant="outline" className="gap-1 text-warn">
      <CircleDashed />
      {t("nucleo.custo.ref.estimado")}
    </Badge>
  )
}

function Cartao({
  servico,
  titulo,
  selo,
  children,
}: {
  servico: string
  titulo: string
  selo?: Selo
  children: ReactNode
}) {
  return (
    <div className="surface flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">{servico}</p>
          <h3 className="mt-1 text-sm leading-snug font-medium">{titulo}</h3>
        </div>
        {selo && <SeloCusto tipo={selo} />}
      </div>
      {children}
    </div>
  )
}

const Valor = ({ children }: { children: ReactNode }) => (
  <p className="text-xl font-semibold tracking-tight tabular-nums">
    {children}
  </p>
)
const Nota = ({ children }: { children: ReactNode }) => (
  <p className="text-xs leading-relaxed text-muted-foreground">{children}</p>
)

/** Data por extenso no idioma da tela (2 de outubro de 2026, October 2, 2026). Em UTC, para o fuso do navegador não mexer no dia. */
const dataLonga = (ano: number, mes: number, dia: number) =>
  new Date(Date.UTC(ano, mes - 1, dia)).toLocaleDateString(localeAtual(), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  })

const niveisOpenrouter = (): {
  nivel: string
  valor: string
  selo: Selo
  nota?: string
}[] => [
  {
    nivel: t("nucleo.custo.ref.nivelEconomico"),
    valor: fmtUsd(0.034),
    selo: "estimado",
  },
  {
    nivel: t("nucleo.custo.ref.nivelPadrao"),
    valor: fmtUsd(0.067),
    selo: "medido",
    nota: t("nucleo.custo.ref.nivelPadraoNota", { valor: fmtUsdFino(0.0685) }),
  },
  { nivel: "Pro", valor: fmtUsd(0.134), selo: "estimado" },
]

/**
 * Preço de cada etapa antes de pedir. Estes números não vêm da API: são o que já foi conferido em uso real
 * ("medido") ou o preço publicado pelo serviço ("estimado"). O limite do dia é o único valor vivo.
 */
export function CustoReferencias({
  orcamentoUsdDia,
}: {
  orcamentoUsdDia: number
}) {
  return (
    <div className="space-y-4">
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        <Trans
          chave="nucleo.custo.ref.intro"
          componentes={{ b: <b className="font-medium text-foreground" /> }}
        />
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Cartao
          servico="Apify"
          titulo={t("nucleo.custo.ref.adLibraryTitulo")}
          selo="estimado"
        >
          <Valor>
            {t("nucleo.custo.ref.adLibraryValor", {
              valor: moedaUsd(0.0058, 4),
            })}
          </Valor>
          <Nota>{t("nucleo.custo.ref.adLibraryNota")}</Nota>
        </Cartao>

        <Cartao
          servico="Apify"
          titulo={t("nucleo.custo.ref.instagramTitulo")}
          selo="medido"
        >
          <Valor>
            {t("nucleo.custo.ref.instagramValor", {
              valor: moedaUsd(0.0027, 4),
            })}
          </Valor>
          <Nota>
            {t("nucleo.custo.ref.medidoEm", { data: dataLonga(2026, 10, 2) })}
          </Nota>
        </Cartao>

        <Cartao
          servico="OpenRouter"
          titulo={t("nucleo.custo.ref.videoTitulo")}
          selo="medido"
        >
          <Valor>
            {t("nucleo.custo.ref.cerca", { valor: moedaUsd(0.009, 3) })}
          </Valor>
          <Nota>
            {t("nucleo.custo.ref.videoNota", {
              data: dataLonga(2026, 10, 3),
              valor: moedaUsd(0.0091, 4),
            })}
          </Nota>
        </Cartao>

        <Cartao
          servico="OpenRouter"
          titulo={t("nucleo.custo.ref.imagemTitulo")}
          selo="medido"
        >
          <Valor>
            {t("nucleo.custo.ref.cerca", { valor: moedaUsd(0.0055, 4) })}
          </Valor>
          <Nota>
            {t("nucleo.custo.ref.medidoEm", { data: dataLonga(2026, 10, 2) })}
          </Nota>
        </Cartao>

        <Cartao
          servico="Jev"
          titulo={t("nucleo.custo.ref.jevTitulo")}
          selo="medido"
        >
          <Valor>
            {t("nucleo.custo.ref.cerca", { valor: moedaUsd(0.0004, 4) })}
          </Valor>
          <Nota>{t("nucleo.custo.ref.jevNota")}</Nota>
        </Cartao>

        <Cartao
          servico="OpenRouter"
          titulo={t("nucleo.custo.ref.textosTitulo")}
          selo="medido"
        >
          <Valor>
            {t("nucleo.custo.ref.textosValor", { valor: moedaUsd(0.002, 3) })}
          </Valor>
          <Nota>{t("nucleo.custo.ref.textosNota")}</Nota>
        </Cartao>

        <Cartao
          servico="OpenRouter"
          titulo={t("nucleo.custo.ref.geracaoTitulo")}
        >
          <ul className="space-y-2">
            {niveisOpenrouter().map((n) => (
              <li
                key={n.nivel}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
              >
                <span className="text-sm">
                  {n.nivel}
                  {n.nota && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      ({n.nota})
                    </span>
                  )}
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="font-semibold tabular-nums">{n.valor}</span>
                  <SeloCusto tipo={n.selo} />
                </span>
              </li>
            ))}
          </ul>
        </Cartao>

        <Cartao
          servico={t("nucleo.custo.ref.limiteServico")}
          titulo={t("nucleo.custo.ref.limiteTitulo")}
        >
          <Valor>
            {t("nucleo.custo.ref.limiteValor", {
              valor: fmtLimite(orcamentoUsdDia),
            })}
          </Valor>
          <Nota>
            {t("nucleo.custo.ref.limiteNota", {
              bloco: t("nucleo.custo.hoje.titulo"),
              botao: t("nucleo.custo.limite.mudar"),
            })}
          </Nota>
        </Cartao>
      </div>
    </div>
  )
}
