import { motion } from "motion/react"
import { ExternalLink, Info } from "lucide-react"
import { Aviso } from "@/components/aviso"
import type {
  Anunciante,
  GrupoDestino,
  TextoRepetido,
} from "@/modulos/pesquisa/lib/types"
import { localeAtual, t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { caminhoDoGrupo, textoMaisAntigo, urlSegura } from "./anuncios-util"

export function Barra({
  pct,
  className,
  atraso = 0,
}: {
  pct: number
  className?: string
  atraso?: number
}) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-foreground/[0.08]">
      <motion.div
        className={cn("h-full rounded-full", className)}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1], delay: atraso }}
      />
    </div>
  )
}

/** "A e B" ou "A, B e mais 2" (no idioma da tela). */
function listaDeNomes(nomes: string[], max = 2): string {
  if (nomes.length <= max)
    return new Intl.ListFormat(localeAtual(), {
      style: "long",
      type: "conjunction",
    }).format(nomes)
  return t("pesquisa.blocos.nomesEMais", {
    nomes: nomes.slice(0, max).join(", "),
    n: nomes.length - max,
  })
}

/**
 * Páginas para onde os anúncios levam, da mais usada para a menos. Com `aoEscolher`, cada linha vira um botão
 * que filtra os anúncios por aquela página.
 */
export function DestinosLista({
  destinos,
  mostrarDominio,
  escolhido,
  aoEscolher,
  max = 8,
}: {
  destinos: GrupoDestino[]
  /** Em buscas por palavra o domínio muda de linha para linha. No site de um concorrente, só o caminho importa. */
  mostrarDominio: boolean
  escolhido?: string | null
  aoEscolher?: (g: GrupoDestino) => void
  max?: number
}) {
  const visiveis = destinos.slice(0, max)
  return (
    <div className="space-y-2">
      <ul className="divide-y rounded-lg border">
        {visiveis.map((g) => {
          const rotulo = mostrarDominio ? g.chave : caminhoDoGrupo(g)
          const url = urlSegura(g.destino)
          const detalhes = [
            textoMaisAntigo(g.maisAntigoDias),
            g.anunciantes.length > 0
              ? t("pesquisa.blocos.anunciantesLista", {
                  count: g.anunciantes.length,
                  nomes: listaDeNomes(g.anunciantes),
                })
              : null,
          ]
            .filter(Boolean)
            .join(" · ")
          const conteudo = (
            <>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium break-all">
                  {rotulo}
                </span>
                {detalhes && (
                  <span className="block text-xs text-muted-foreground">
                    {detalhes}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-right text-xs text-muted-foreground tabular-nums">
                <b className="block text-sm font-semibold text-foreground">
                  {t("pesquisa.anuncios.contagem", { count: g.anuncios })}
                </b>
                {t("pesquisa.anuncios.ativosNoAr", { n: g.ativos })}
              </span>
            </>
          )
          const marcado = escolhido === g.chave
          return (
            <li
              key={g.chave}
              className={cn("flex items-stretch", marcado && "bg-brand/10")}
            >
              {aoEscolher ? (
                <button
                  type="button"
                  aria-pressed={marcado}
                  onClick={() => aoEscolher(g)}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                >
                  {conteudo}
                </button>
              ) : (
                <div className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5">
                  {conteudo}
                </div>
              )}
              {url && (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t("pesquisa.blocos.abrirOutraAba")}
                  aria-label={t("pesquisa.blocos.abrirRotulo", { rotulo })}
                  className="grid w-10 shrink-0 place-items-center text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
                >
                  <ExternalLink className="size-4" />
                </a>
              )}
            </li>
          )
        })}
      </ul>
      {destinos.length > visiveis.length && (
        <p className="text-xs text-muted-foreground">
          {t("pesquisa.blocos.destinosMostrando", {
            mostradas: visiveis.length,
            total: destinos.length,
          })}
        </p>
      )}
    </div>
  )
}

/** Títulos ou textos que aparecem em mais de um anúncio. */
export function TextosRepetidos({
  eyebrow,
  titulo,
  itens,
}: {
  eyebrow: string
  titulo: string
  itens: TextoRepetido[]
}) {
  if (itens.length === 0) return null
  return (
    <section className="surface space-y-4 p-5">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h3 className="mt-1 text-lg font-medium">{titulo}</h3>
      </div>
      <ul className="space-y-3">
        {itens.map((item, i) => (
          <li
            key={`${i}-${item.texto}`}
            className="space-y-1 border-l-2 border-brand/40 pl-3"
          >
            <p className="line-clamp-4 text-sm leading-relaxed whitespace-pre-line">
              {item.texto}
            </p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {t("pesquisa.blocos.emAnuncios", { count: item.anuncios })}
              {item.maisAntigoDias !== null &&
                ` · ${textoMaisAntigo(item.maisAntigoDias)}`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Quem mais anuncia no pedido. */
export function AnunciantesLista({
  anunciantes,
  max = 8,
}: {
  anunciantes: Anunciante[]
  max?: number
}) {
  const visiveis = anunciantes.slice(0, max)
  const maior = Math.max(1, ...visiveis.map((a) => a.anuncios))
  return (
    <div className="space-y-3">
      {visiveis.map((a, i) => (
        <div key={a.pageId} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate font-medium">{a.nome}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
              {t("pesquisa.anuncios.contagem", { count: a.anuncios })} ·{" "}
              {t("pesquisa.anuncios.ativosNoAr", { n: a.ativos })}
            </span>
          </div>
          <Barra
            pct={(a.anuncios / maior) * 100}
            className="bg-brand"
            atraso={i * 0.05}
          />
        </div>
      ))}
      {anunciantes.length > visiveis.length && (
        <p className="text-xs text-muted-foreground">
          {t("pesquisa.blocos.anunciantesMostrando", {
            mostrados: visiveis.length,
            total: anunciantes.length,
          })}
        </p>
      )}
    </div>
  )
}

/** Como a nota de um anúncio é calculada, em uma frase para quem não é técnico. */
export function ExplicacaoDaNota() {
  return (
    <Aviso icone={<Info className="size-4" />}>
      {t("pesquisa.blocos.explicacaoNota")}
    </Aviso>
  )
}
