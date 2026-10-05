import { CalendarClock } from "lucide-react"
import { Link } from "react-router"
import { motion } from "motion/react"
import { ScoreRing } from "@/components/score-ring"
import { fmtData, fmtNum } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { formatarTaxa } from "@/modulos/pesquisa/lib/redes"
import type { Acompanhado } from "@/modulos/pesquisa/lib/types"
import { ritmoDaAgenda } from "./agenda-dialog"
import { EtiquetaSelos } from "./etiqueta-selo"
import { Avatar, itemLista } from "./perfil-card"
import { RedeIcone } from "./rede-icone"

/**
 * Cartão de um perfil acompanhado na página Redes sociais: foto, nome, uma ficha por rede e o que há de mais importante.
 * O link do cabeçalho cobre o cartão inteiro (after:inset-0), e os selos de etiqueta ficam por cima dele, como botões de verdade.
 * `aoEscolherEtiqueta`: a tela tem a barra de etiquetas e clicar num selo filtra a lista; sem ela, o selo leva à página da etiqueta.
 */
export function AcompanhadoCard({
  acompanhado,
  aoEscolherEtiqueta,
}: {
  acompanhado: Acompanhado
  aoEscolherEtiqueta?: (id: string) => void
}) {
  const contas = acompanhado.contas
  const total = contas.reduce((s, c) => s + c.totalPublicacoes, 0)
  const notas = contas.map((c) => c.notaMedia).filter((n): n is number => n !== null)
  const nota = notas.length ? Math.round(notas.reduce((s, n) => s + n, 0) / notas.length) : null
  const taxas = contas.map((c) => c.taxaEngajamento).filter((n): n is number => n !== null)
  const melhorTaxa = taxas.length ? Math.max(...taxas) : null
  const ultima = contas.map((c) => c.coletadoEm).filter((d): d is string => d !== null).sort().at(-1) ?? null
  const principal = contas[0]

  return (
    <motion.div variants={itemLista} whileHover={{ y: -3 }} className="surface surface-hover relative space-y-4 p-5">
      <Link
        to={`/organico/${acompanhado.id}`}
        className="flex items-start gap-3 rounded-md after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
      >
        <Avatar nome={acompanhado.nome} fotoUrl={acompanhado.fotoUrl} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{acompanhado.nome}</p>
          <p className="truncate text-sm text-muted-foreground">{principal ? `@${principal.usuario}` : ""}</p>
        </div>
        <ScoreRing nota={nota} tamanho={44} />
      </Link>

      <ul className="flex flex-wrap gap-1.5" aria-label={t("pesquisa.acompanhado.redes")}>
        {contas.map((c) => (
          <li key={c.id} className="inline-flex items-center gap-1.5 rounded-full border bg-accent/40 px-2.5 py-1 text-xs">
            <RedeIcone rede={c.plataforma} comNome />
            {c.seguidores !== null && <span className="tabular-nums text-muted-foreground">{fmtNum(c.seguidores)}</span>}
          </li>
        ))}
      </ul>

      <EtiquetaSelos etiquetas={acompanhado.etiquetas} mais={acompanhado.etiquetasMais} aoEscolher={aoEscolherEtiqueta} />

      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 border-t pt-3 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
        <span>{t("pesquisa.publicacoes.contagem", { count: total })}</span>
        {melhorTaxa !== null && <span>{t("pesquisa.acompanhado.engajamento", { taxa: formatarTaxa(melhorTaxa, localeAtual()) ?? "" })}</span>}
        {ultima && <span>{fmtData(ultima)}</span>}
        {acompanhado.agenda?.ativa && (
          <span className="inline-flex items-center gap-1 text-brand-soft">
            <CalendarClock className="size-3" aria-hidden />
            {t("pesquisa.agenda.botaoAtiva", { ritmo: ritmoDaAgenda(acompanhado.agenda.intervaloDias) })}
          </span>
        )}
      </div>
    </motion.div>
  )
}
