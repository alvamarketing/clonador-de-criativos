import {
  ExternalLink,
  Globe,
  MessageCircle,
  Search,
  ShoppingCart,
  type LucideIcon,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { FormatIcon } from "@/modulos/pesquisa/components/format-icon"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import { urlSegura } from "@/modulos/pesquisa/lib/google"
import {
  barraDeIdade,
  corDaFatia,
  descricaoDaBarra,
  DIAS_DO_SUSTENTADO,
  diasEscritos,
  entradaParaMostrar,
  fmtInteiro,
  formatosDoAnunciante,
  resumoDaTransparencia,
  rotuloDaFaixa,
} from "../lib/anunciante"
import type {
  DistribuicaoDeIdade,
  EntradaDoFunil,
  GoogleDoConcorrente,
  MetricasDoAnunciante,
  TransparenciaDoGoogle,
} from "../lib/types"

/**
 * As peças do anunciante do modo Anúncios, usadas na escolha e na coluna do concorrente: a barra de idade dos criativos, as métricas,
 * a entrada do funil e os selos do Google. Só tokens do app (claro, escuro e a cor de destaque que a pessoa escolheu).
 */

/**
 * A distribuição de idade dos criativos ativos em uma barra de cinco faixas, do tom claro ao cheio da cor de destaque. A cor não é a
 * única pista: a barra é lida em voz alta como imagem, e a legenda escreve o nome e o número de cada faixa.
 */
export function BarraDeIdade({
  distribuicao,
}: {
  distribuicao: DistribuicaoDeIdade
}) {
  const barra = barraDeIdade(distribuicao)
  return (
    <div className="space-y-1.5">
      <div
        role="img"
        aria-label={descricaoDaBarra(barra)}
        className="flex h-2.5 w-full gap-px overflow-hidden rounded-full bg-accent ring-1 ring-border"
      >
        {barra.fatias
          .filter((f) => f.n > 0)
          .map((f) => (
            <span
              key={f.id}
              className="block h-full min-w-[3px]"
              style={{
                width: `${f.pct}%`,
                backgroundColor: corDaFatia(f.intensidade),
              }}
            />
          ))}
      </div>
      {barra.vazia ? (
        <p className="text-xs text-muted-foreground">
          {t("funil.idade.semCriativos")}
        </p>
      ) : (
        <ul
          aria-hidden
          className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground"
        >
          {barra.fatias.map((f) => (
            <li
              key={f.id}
              className={cn(
                "inline-flex items-center gap-1.5",
                f.n === 0 && "opacity-60"
              )}
            >
              <i
                className="block size-2.5 shrink-0 rounded-sm ring-1 ring-border"
                style={{ backgroundColor: corDaFatia(f.intensidade) }}
              />
              <span>{rotuloDaFaixa(f.id)}</span>
              <b className="font-semibold text-foreground tabular-nums">
                {f.n}
              </b>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function Metrica({
  rotulo,
  valor,
  dica,
}: {
  rotulo: string
  valor: string
  dica?: string
}) {
  return (
    <div className="min-w-0">
      <dt className="eyebrow">{rotulo}</dt>
      <dd className="text-base font-semibold tabular-nums">{valor}</dd>
      {dica && (
        <dd className="text-[11px] leading-snug text-muted-foreground">
          {dica}
        </dd>
      )}
    </div>
  )
}

/**
 * Os números do anunciante: criativos ativos, criativo-dias (a soma dos dias no ar), o mais antigo, os sustentados e as cópias, mais a
 * barra de idade e os formatos. É indício do que o anunciante sustenta, não do que ele gasta nem vende.
 */
export function MetricasDoAnuncianteBloco({
  metricas,
}: {
  metricas: MetricasDoAnunciante
}) {
  const formatos = formatosDoAnunciante(metricas.formatos)
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Metrica
          rotulo={t("funil.metricas.rotuloCriativos")}
          valor={fmtInteiro(metricas.criativosAtivos)}
        />
        <Metrica
          rotulo={t("funil.metricas.rotuloCriativoDias")}
          valor={fmtInteiro(metricas.criativoDias)}
          dica={t("funil.metricas.criativoDiasDica")}
        />
        <Metrica
          rotulo={t("funil.metricas.rotuloMaisAntigo")}
          valor={diasEscritos(metricas.maisAntigoDias)}
        />
        <Metrica
          rotulo={t("funil.metricas.rotuloSustentados")}
          valor={fmtInteiro(metricas.sustentados90)}
          dica={t("funil.metricas.sustentadosDica", {
            dias: DIAS_DO_SUSTENTADO,
          })}
        />
        <Metrica
          rotulo={t("funil.metricas.rotuloCopias")}
          valor={fmtInteiro(metricas.copias)}
          dica={t("funil.metricas.copiasDica")}
        />
      </dl>
      <BarraDeIdade distribuicao={metricas.distribuicao} />
      {formatos.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {formatos.map((f) => (
            <li
              key={f.formato}
              className="inline-flex items-center gap-1.5 rounded-full border bg-background/60 px-2 py-0.5 text-[11px] font-medium tabular-nums"
            >
              <FormatIcon formato={f.formato} className="size-3" />
              {nomeDoFormato(f.formato)} {f.n}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const ICONE_DA_ENTRADA: Record<EntradaDoFunil["tipo"], LucideIcon> = {
  pagina: Globe,
  whatsapp: MessageCircle,
  checkout: ShoppingCart,
}

/**
 * Por onde o anunciante leva quem clica: a página (com o domínio), o WhatsApp direto ou o checkout direto. WhatsApp e checkout não têm
 * página para ler, e o checkout vem com a nota de que só foi registrado e nunca é aberto. Só a página vira link.
 */
export function EntradaDoAnunciante({
  entrada,
  className,
}: {
  entrada: EntradaDoFunil
  className?: string
}) {
  const e = entradaParaMostrar(entrada)
  const Icone = ICONE_DA_ENTRADA[e.tipo]
  return (
    <div className={cn("flex items-start gap-2 text-sm", className)}>
      <Icone
        className={cn(
          "mt-0.5 size-4 shrink-0",
          e.tipo === "whatsapp" ? "text-ok" : "text-brand-soft"
        )}
        aria-hidden
      />
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">
          {t("funil.entrada.titulo")}
        </p>
        {e.url ? (
          <a
            href={e.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1 font-medium break-all underline underline-offset-4"
          >
            {e.rotulo}
            <ExternalLink
              className="size-3 shrink-0 text-muted-foreground"
              aria-hidden
            />
          </a>
        ) : (
          <p className="font-medium [overflow-wrap:anywhere]">{e.rotulo}</p>
        )}
        {e.nota && (
          <p className="text-xs leading-snug text-muted-foreground">{e.nota}</p>
        )}
      </div>
    </div>
  )
}

/**
 * O que o Google mostrou do concorrente, só como marca: "Aparece nos anúncios pagos do Google" e "Google: posição N". Sem nenhum dos dois,
 * uma marca apagada diz que o cruzamento rodou e não achou. Não escolhe nem tira ninguém do mapa.
 */
export function SelosDoGoogle({ google }: { google: GoogleDoConcorrente }) {
  // Modo Pessoa: o cruzamento é o Transparency Center (por domínio), e "não apareceu no Google" não se aplica.
  if (google.transparencia) return <TransparenciaNaFicha transparencia={google.transparencia} />
  const algum = google.anunciosPagos || google.posicao !== null
  return (
    <ul
      aria-label={t("funil.google.titulo")}
      className="flex flex-wrap gap-1.5"
    >
      {google.anunciosPagos && (
        <li>
          <Badge
            variant="outline"
            className="h-auto gap-1 py-0.5 text-left whitespace-normal text-brand-soft"
          >
            <Search aria-hidden />
            {t("funil.google.anunciosPagos")}
          </Badge>
        </li>
      )}
      {google.posicao !== null && (
        <li>
          <Badge
            variant="outline"
            className="h-auto gap-1 py-0.5 text-left whitespace-normal tabular-nums"
          >
            <Search aria-hidden />
            {t("funil.google.posicao", { n: google.posicao })}
          </Badge>
        </li>
      )}
      {!algum && (
        <li>
          <Badge
            variant="outline"
            className="h-auto gap-1 py-0.5 text-left whitespace-normal text-muted-foreground"
          >
            <Search aria-hidden />
            {t("funil.google.nenhum")}
          </Badge>
        </li>
      )}
    </ul>
  )
}

/**
 * Modo Pessoa: os anúncios do Google do domínio da oferta, na coluna da ficha. Diz quantos são, há quanto tempo o mais antigo aparece,
 * quem anuncia e que o número vale para o domínio inteiro (qualquer página dele, no máximo 20 anúncios). O link só leva ao Transparency
 * Center para conferir. Nomes de quem anuncia são texto de terceiros.
 */
export function TransparenciaNaFicha({ transparencia }: { transparencia: TransparenciaDoGoogle }) {
  const link = urlSegura(transparencia.url)
  const quem = transparencia.anunciantes.map((a) => `${a.nome} (${a.anuncios})`).join(", ")
  return (
    <div className="space-y-1.5" aria-label={t("funil.google.titulo")}>
      <ul className="flex flex-wrap items-center gap-1.5">
        <li>
          <Badge
            variant="outline"
            className={cn("h-auto gap-1 py-0.5 text-left whitespace-normal tabular-nums", transparencia.status === "ok" ? "text-brand-soft" : "text-muted-foreground")}
          >
            <Search aria-hidden />
            {resumoDaTransparencia(transparencia)}
          </Badge>
        </li>
        {link && (
          <li>
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs underline underline-offset-4"
            >
              {t("funil.google.verNoGoogle")}
              <ExternalLink className="size-3 shrink-0 text-muted-foreground" aria-hidden />
            </a>
          </li>
        )}
      </ul>
      {transparencia.status === "ok" && quem && (
        <p className="text-xs [overflow-wrap:anywhere] text-muted-foreground">
          {t("funil.google.quemAnuncia")}: {quem}
        </p>
      )}
      {transparencia.status !== "falhou" && (
        <p className="text-[11px] text-muted-foreground">
          {t("funil.google.valeParaODominio", { dominio: transparencia.dominio })}
        </p>
      )}
    </div>
  )
}
