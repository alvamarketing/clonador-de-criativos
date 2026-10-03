import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CalendarClock, LoaderCircle } from "lucide-react"
import { Link } from "react-router"
import { Segmentado } from "@/components/segmentado"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { fmtData, fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import type { Acompanhado } from "@/modulos/pesquisa/lib/types"

const INTERVALOS = [1, 7, 14, 30]
const QUANTIDADES = ["5", "10", "20", "30"]

/** O nome do ritmo, no meio de uma frase: "Atualiza toda semana". */
export const ritmoDaAgenda = (dias: number) => t(`pesquisa.agenda.ritmo.${dias}`)

/**
 * Atualização automática de um perfil: de tantos em tantos dias o servidor busca o que é novo em todas as contas.
 * Mostra o custo máximo por mês antes de ligar. Só roda enquanto o servidor estiver ligado.
 */
export function AgendaDialog({ acompanhado }: { acompanhado: Acompanhado }) {
  const agenda = acompanhado.agenda
  const [aberto, setAberto] = useState(false)
  const [ligada, setLigada] = useState(agenda?.ativa ?? true)
  const [intervalo, setIntervalo] = useState(agenda?.intervaloDias ?? 7)
  const [limite, setLimite] = useState(String(agenda?.limitePorConta ?? 10))
  const [erro, setErro] = useState<string | null>(null)
  const cliente = useQueryClient()

  // Ao abrir, começa de novo a partir do que está salvo.
  function mudarAberto(v: boolean) {
    if (v) {
      setLigada(agenda?.ativa ?? true)
      setIntervalo(agenda?.intervaloDias ?? 7)
      setLimite(String(agenda?.limitePorConta ?? 10))
      setErro(null)
    }
    setAberto(v)
  }

  const estimativa = useQuery({
    queryKey: ["estimativa-atualizacao", "acompanhado", acompanhado.id, limite],
    queryFn: () => apiPesquisa.estimarAtualizacao({ acompanhadoId: acompanhado.id }, Number(limite)),
    enabled: aberto,
  })

  const salvar = useMutation({
    mutationFn: () => apiPesquisa.salvarAgenda(acompanhado.id, { intervaloDias: intervalo, limitePorConta: Number(limite), ativa: ligada }),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["acompanhado", acompanhado.id] })
      void cliente.invalidateQueries({ queryKey: ["perfis"] })
      setAberto(false)
    },
    onError: (e) => setErro(e.message),
  })

  const porMes = estimativa.data ? Math.round((30 / intervalo) * estimativa.data.totalUsd * 100) / 100 : null
  const semContas = acompanhado.contas.length === 0

  return (
    <Dialog open={aberto} onOpenChange={mudarAberto}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2" disabled={semContas}>
          <CalendarClock className="size-4" aria-hidden />
          {agenda?.ativa ? t("pesquisa.agenda.botaoAtiva", { ritmo: ritmoDaAgenda(agenda.intervaloDias) }) : t("pesquisa.agenda.botao")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form
          className="space-y-5"
          onSubmit={(ev) => {
            ev.preventDefault()
            setErro(null)
            salvar.mutate()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("pesquisa.agenda.titulo")}</DialogTitle>
            <DialogDescription>{t("pesquisa.agenda.descricao")}</DialogDescription>
          </DialogHeader>

          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={ligada}
              onChange={(e) => setLigada(e.target.checked)}
              className="mt-0.5 size-4 accent-[var(--brand)]"
            />
            <span>{t("pesquisa.agenda.ligar")}</span>
          </label>

          <div className={ligada ? "space-y-4" : "pointer-events-none space-y-4 opacity-50"} aria-disabled={!ligada}>
            <div className="space-y-1.5">
              <p className="eyebrow">{t("pesquisa.agenda.quantoEmQuanto")}</p>
              <Segmentado<string>
                rotulo={t("pesquisa.agenda.quantoEmQuanto")}
                valor={String(intervalo)}
                aoMudar={(v) => setIntervalo(Number(v))}
                opcoes={INTERVALOS.map((d) => ({ valor: String(d), texto: t(`pesquisa.agenda.opcao.${d}`) }))}
              />
            </div>
            <div className="space-y-1.5">
              <label className="eyebrow">{t("pesquisa.agenda.quantas")}</label>
              <Select value={limite} onValueChange={setLimite}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {QUANTIDADES.map((q) => (
                    <SelectItem key={q} value={q}>
                      {t("pesquisa.publicacoes.contagem", { count: Number(q) })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="rounded-lg border bg-accent/40 p-3 text-sm">
              {porMes === null ? (
                t("pesquisa.comum.calculandoCusto")
              ) : (
                <>
                  <b className="font-medium tabular-nums">{t("pesquisa.agenda.custoMes", { valor: fmtUsd(porMes) })}</b>
                  <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                    {t("pesquisa.agenda.custoMesExplicacao", { count: acompanhado.contas.length })}
                  </span>
                </>
              )}
            </p>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            {t("pesquisa.agenda.aviso")}{" "}
            <Link to="/custos" className="text-foreground underline underline-offset-4" onClick={() => setAberto(false)}>
              {t("pesquisa.agenda.verCustos")}
            </Link>
          </p>
          {agenda?.ativa && (
            <p className="text-xs text-muted-foreground">
              {t("pesquisa.agenda.proxima", { data: fmtData(agenda.proximaEm) })}
              {agenda.ultimaEm && ` · ${t("pesquisa.agenda.ultima", { data: fmtData(agenda.ultimaEm) })}`}
            </p>
          )}
          {erro && (
            <p role="alert" className="text-sm text-destructive">
              {erro}
            </p>
          )}

          <DialogFooter>
            <Button type="submit" disabled={salvar.isPending || (agenda === null && !ligada)} className="gap-2">
              {salvar.isPending && <LoaderCircle className="size-4 animate-spin" />}
              {t("pesquisa.agenda.salvar")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
