import { useState } from "react"
import { Link, useNavigate, useParams } from "react-router"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { motion } from "motion/react"
import { ArrowLeft, Plus, SearchX, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/empty-state"
import { ServidorFora } from "@/lib/api"
import { t } from "@/lib/i18n"
import { AdicionarRedeDialog } from "@/modulos/pesquisa/components/adicionar-rede-dialog"
import { AgendaDialog } from "@/modulos/pesquisa/components/agenda-dialog"
import { AtualizarDialog } from "@/modulos/pesquisa/components/atualizar-dialog"
import { CanalCard } from "@/modulos/pesquisa/components/canal-card"
import { PublicacoesDaConta } from "@/modulos/pesquisa/components/publicacoes-da-conta"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Avatar, itemLista } from "@/modulos/pesquisa/components/perfil-card"
import { RedeIcone } from "@/modulos/pesquisa/components/rede-icone"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { useAcompanhado } from "@/modulos/pesquisa/lib/queries"
import { REDES, type Rede } from "@/modulos/pesquisa/lib/redes"

const grade = { oculto: {}, visivel: { transition: { staggerChildren: 0.06 } } }

/** Um perfil acompanhado: foto, uma ficha por rede para comparar, e os botões de adicionar rede, atualizar e atualizar sozinho. */
export function AcompanhadoPage() {
  const { id = "" } = useParams()
  const { data: acompanhado, isLoading, isError, error } = useAcompanhado(id)
  const [novaRede, setNovaRede] = useState<Rede | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const navegar = useNavigate()
  const cliente = useQueryClient()

  const apagar = useMutation({
    mutationFn: () => apiPesquisa.apagarAcompanhado(id),
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ["perfis"] })
      navegar("/redes")
    },
  })

  if (isError) {
    const fora = error instanceof ServidorFora
    return (
      <EmptyState
        icone={<SearchX className="size-5" />}
        titulo={fora ? t("pesquisa.pedido.erroServidorFora") : t("pesquisa.acompanhado.naoEncontrado")}
        texto={fora ? t("pesquisa.erro.servidorNaoFalou") : t("pesquisa.acompanhado.naoExiste")}
      />
    )
  }
  if (isLoading || !acompanhado) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-80" />
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-56 rounded-xl" />
          ))}
        </div>
      </div>
    )
  }

  const contas = acompanhado.contas
  const taxas = contas.filter((c) => c.taxaEngajamento !== null)
  // Só destaca o canal que mais engaja quando há pelo menos dois para comparar.
  const campea = taxas.length >= 2 ? taxas.reduce((a, b) => ((b.taxaEngajamento ?? 0) > (a.taxaEngajamento ?? 0) ? b : a)) : null
  const faltam = REDES.filter((r) => !contas.some((c) => c.plataforma === r.id))

  return (
    <div className="space-y-8">
      <div className="space-y-5">
        <Link to="/redes" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="size-4" />
          {t("pesquisa.perfil.todos")}
        </Link>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar nome={acompanhado.nome} fotoUrl={acompanhado.fotoUrl} tamanho={64} />
          <div className="min-w-0 flex-1 space-y-1">
            <h1 className="truncate text-2xl font-semibold tracking-tight sm:text-3xl">{acompanhado.nome}</h1>
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {contas.map((c) => (
                <RedeIcone key={c.id} rede={c.plataforma} comNome />
              ))}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AgendaDialog acompanhado={acompanhado} />
            <AtualizarDialog alvo={{ tipo: "acompanhado", id: acompanhado.id }} nome={acompanhado.nome} rotulo={t("pesquisa.atualizar.botaoTudo")} variante="default" />
          </div>
        </div>
      </div>

      <section className="space-y-4" aria-labelledby="canais">
        <div className="space-y-1">
          <h2 id="canais" className="text-lg font-medium">
            {t("pesquisa.acompanhado.redes")}
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">{t("pesquisa.acompanhado.redesDescricao")}</p>
        </div>
        <motion.div className="grid gap-4 md:grid-cols-2" variants={grade} initial="oculto" animate="visivel">
          {contas.map((c) => (
            <motion.div key={c.id} variants={itemLista} className="flex">
              <div className="flex-1">
                <CanalCard conta={c} destaque={campea?.id === c.id} />
              </div>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {contas.length > 0 && (
        <section className="space-y-4" aria-labelledby="publicacoes">
          <h2 id="publicacoes" className="text-lg font-medium">
            {t("pesquisa.acompanhado.publicacoes")}
          </h2>
          {contas.length === 1 ? (
            <PublicacoesDaConta contaId={contas[0]!.id} />
          ) : (
            <Tabs defaultValue={(contas.find((c) => c.totalPublicacoes > 0) ?? contas[0]!).id} className="gap-4">
              <TabsList>
                {contas.map((c) => (
                  <TabsTrigger key={c.id} value={c.id}>
                    <RedeIcone rede={c.plataforma} comNome />
                  </TabsTrigger>
                ))}
              </TabsList>
              {contas.map((c) => (
                <TabsContent key={c.id} value={c.id}>
                  <PublicacoesDaConta contaId={c.id} />
                </TabsContent>
              ))}
            </Tabs>
          )}
        </section>
      )}

      {faltam.length > 0 && (
        <section className="space-y-3" aria-labelledby="adicionar">
          <h2 id="adicionar" className="text-lg font-medium">
            {t("pesquisa.acompanhado.adicionarRede")}
          </h2>
          <div className="flex flex-wrap gap-2">
            {faltam.map((r) => (
              <Button key={r.id} variant="outline" className="gap-2" onClick={() => setNovaRede(r.id)}>
                <Plus className="size-4" aria-hidden />
                <r.icone className="size-4 text-brand-soft" aria-hidden />
                {r.nome}
              </Button>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3 border-t pt-6">
        {confirmando ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">{t("pesquisa.acompanhado.removerConfirma")}</span>
            <Button variant="destructive" className="h-9 px-3" disabled={apagar.isPending} onClick={() => apagar.mutate()}>
              {t("pesquisa.acompanhado.removerSim")}
            </Button>
            <Button variant="ghost" className="h-9 px-3" onClick={() => setConfirmando(false)}>
              {t("pesquisa.acompanhado.removerNao")}
            </Button>
          </div>
        ) : (
          <Button variant="ghost" className="gap-2 text-muted-foreground" onClick={() => setConfirmando(true)}>
            <Trash2 className="size-4" aria-hidden />
            {t("pesquisa.acompanhado.remover")}
          </Button>
        )}
      </section>

      <AdicionarRedeDialog acompanhadoId={acompanhado.id} rede={novaRede} aoFechar={() => setNovaRede(null)} />
    </div>
  )
}
