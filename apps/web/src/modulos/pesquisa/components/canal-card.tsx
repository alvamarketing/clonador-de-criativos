import { AlertTriangle, ArrowRight, LoaderCircle, Trophy } from "lucide-react"
import { Link } from "react-router"
import { fmtData, fmtNum } from "@/lib/analise"
import { localeAtual, t } from "@/lib/i18n"
import { Button } from "@/components/ui/button"
import { nomeDoFormato } from "@/modulos/pesquisa/lib/analise"
import { formatarTaxa, redeDe } from "@/modulos/pesquisa/lib/redes"
import type { ContaResumo } from "@/modulos/pesquisa/lib/types"
import { AtualizarDialog } from "./atualizar-dialog"
import { Avatar } from "./perfil-card"
import { RedeIcone } from "./rede-icone"

function Medida({ rotulo, valor, dica }: { rotulo: string; valor: string; dica?: string }) {
  return (
    <div className="space-y-0.5" title={dica}>
      <p className="eyebrow">{rotulo}</p>
      <p className="text-lg font-semibold tracking-tight tabular-nums">{valor}</p>
    </div>
  )
}

/** Uma rede do perfil na visão geral: seguidores, publicações, engajamento e nota, com os botões de abrir e atualizar. */
export function CanalCard({ conta, destaque }: { conta: ContaResumo; destaque: boolean }) {
  const rede = redeDe(conta.plataforma)
  const taxa = formatarTaxa(conta.taxaEngajamento, localeAtual())
  const andando = (conta.emAndamento ?? 0) > 0
  return (
    <article className="surface flex flex-col gap-4 p-5">
      <div className="flex items-start gap-3">
        <Avatar nome={conta.nome ?? conta.usuario} fotoUrl={conta.fotoUrl} tamanho={40} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 font-medium">
            <RedeIcone rede={rede.id} comNome />
            {destaque && (
              <span className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand-soft">
                <Trophy className="size-3" aria-hidden />
                {t("pesquisa.canal.maisEngajamento")}
              </span>
            )}
          </p>
          <p className="truncate text-sm text-muted-foreground">@{conta.usuario}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        <Medida rotulo={t("pesquisa.canal.seguidores")} valor={conta.seguidores === null ? t("pesquisa.comum.semDado") : fmtNum(conta.seguidores)} />
        <Medida rotulo={t("pesquisa.canal.publicacoes")} valor={fmtNum(conta.totalPublicacoes)} />
        <Medida
          rotulo={t("pesquisa.canal.engajamento")}
          valor={taxa ?? t("pesquisa.comum.semDado")}
          dica={taxa ? t("pesquisa.canal.engajamentoDica") : t("pesquisa.canal.semTaxa")}
        />
        <Medida rotulo={t("pesquisa.canal.nota")} valor={conta.notaMedia === null ? t("pesquisa.comum.semDado") : String(Math.round(conta.notaMedia))} />
      </div>

      <p className="text-xs text-muted-foreground">
        {conta.melhorFormato
          ? t("pesquisa.canal.melhorFormato", { formato: nomeDoFormato(conta.melhorFormato) })
          : conta.taxaEngajamento === null && conta.totalPublicacoes > 0
            ? t("pesquisa.canal.semTaxa")
            : conta.coletadoEm
              ? t("pesquisa.canal.poucasParaComparar")
              : ""}
      </p>

      {andando && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin text-brand-soft" aria-hidden />
          {t("pesquisa.canal.coletando")}
        </p>
      )}
      {conta.erroColeta && !andando && (
        <p role="alert" className="flex items-start gap-2 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {t("pesquisa.canal.erro", { erro: conta.erroColeta })}
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <span className="text-xs text-muted-foreground">
          {conta.coletadoEm ? t("pesquisa.canal.atualizadoEm", { data: fmtData(conta.coletadoEm) }) : t("pesquisa.canal.nuncaColetado")}
        </span>
        <div className="flex items-center gap-2">
          <AtualizarDialog alvo={{ tipo: "conta", id: conta.id }} nome={`${rede.nome} @${conta.usuario}`} rotulo={t("pesquisa.atualizar.botaoConta")} variante="ghost" tamanho="sm" />
          <Button asChild size="sm" className="gap-1.5">
            <Link to={`/perfil/${conta.id}`}>
              {t("pesquisa.canal.abrir")}
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </Button>
        </div>
      </div>
    </article>
  )
}
