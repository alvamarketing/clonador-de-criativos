import type { ReactNode } from "react"
import { Check, CircleDashed } from "lucide-react"
import { fmtLimite } from "./custo-formato"
import { Badge } from "./ui/badge"

type Selo = "medido" | "estimado"

function SeloCusto({ tipo }: { tipo: Selo }) {
  return tipo === "medido" ? (
    <Badge variant="outline" className="gap-1 text-ok">
      <Check />
      medido
    </Badge>
  ) : (
    <Badge variant="outline" className="gap-1 text-warn">
      <CircleDashed />
      estimado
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

const NIVEIS_OPENROUTER: {
  nivel: string
  valor: string
  selo: Selo
  nota?: string
}[] = [
  { nivel: "Econômico", valor: "US$ 0,034", selo: "estimado" },
  {
    nivel: "Padrão",
    valor: "US$ 0,067",
    selo: "medido",
    nota: "medido: US$ 0,0685",
  },
  { nivel: "Pro", valor: "US$ 0,134", selo: "estimado" },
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
        <b className="font-medium text-foreground">Medido</b> quer dizer que o
        app viu esse valor numa cobrança real.{" "}
        <b className="font-medium text-foreground">Estimado</b> é o preço
        publicado pelo serviço, ainda sem conferir no seu uso.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <Cartao
          servico="Apify"
          titulo="Buscar anúncios na Ad Library"
          selo="estimado"
        >
          <Valor>US$ 0,0058 por anúncio</Valor>
          <Nota>
            É o preço publicado do ator do Apify (plano gratuito), ainda não
            medido em uso real. A busca por site paga o dobro de anúncios,
            porque o app descarta os que não levam ao site.
          </Nota>
        </Cartao>

        <Cartao
          servico="Apify"
          titulo="Coletar publicações do Instagram"
          selo="medido"
        >
          <Valor>cerca de US$ 0,0027 por publicação</Valor>
          <Nota>Medido em 2 de outubro de 2026.</Nota>
        </Cartao>

        <Cartao
          servico="OpenRouter"
          titulo="Ler um vídeo de 30 s"
          selo="medido"
        >
          <Valor>cerca de US$ 0,009</Valor>
          <Nota>
            Medido em 3 de outubro de 2026: 1 Reel de 28 s deu US$ 0,0091.
          </Nota>
        </Cartao>

        <Cartao
          servico="OpenRouter"
          titulo="Ler imagem ou carrossel"
          selo="medido"
        >
          <Valor>cerca de US$ 0,0055</Valor>
          <Nota>Medido em 2 de outubro de 2026.</Nota>
        </Cartao>

        <Cartao servico="Jev" titulo="Classificar uma publicação" selo="medido">
          <Valor>cerca de US$ 0,0004</Valor>
          <Nota>
            Por publicação. Dá a abertura, o tema e o papel de cada trecho.
          </Nota>
        </Cartao>

        <Cartao
          servico="OpenRouter"
          titulo="Escrever os textos do clone"
          selo="medido"
        >
          <Valor>cerca de US$ 0,002 por clone</Valor>
          <Nota>Os textos novos de todas as lâminas saem numa chamada só.</Nota>
        </Cartao>

        <Cartao servico="OpenRouter" titulo="Gerar imagem, por imagem">
          <ul className="space-y-2">
            {NIVEIS_OPENROUTER.map((n) => (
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

        <Cartao servico="Seu limite" titulo="Limite diário de gasto">
          <Valor>{fmtLimite(orcamentoUsdDia)} por dia</Valor>
          <Nota>
            Você muda esse valor nesta página, no bloco Hoje, em "Mudar limite".
            Ao estourar, o app para de gastar e volta no dia seguinte. O dia
            vira à meia-noite em UTC (21h em Brasília).
          </Nota>
        </Cartao>
      </div>
    </div>
  )
}
