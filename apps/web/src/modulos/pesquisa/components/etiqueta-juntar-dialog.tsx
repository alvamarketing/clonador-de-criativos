import { useMemo, useState } from "react"
import { useNavigate } from "react-router"
import { EyeOff, LoaderCircle, Merge, TriangleAlert } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { Trans } from "@/components/trans"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { t } from "@/lib/i18n"
import { filtrarPorTipoEBusca } from "@/modulos/pesquisa/lib/etiquetas"
import {
  useEtiquetas,
  useJuntarEtiquetas,
} from "@/modulos/pesquisa/lib/queries"
import type { Etiqueta } from "@/modulos/pesquisa/lib/types"
import { IconeDeTipo, nomeDoTipoDeEtiqueta } from "./etiqueta-tipo"

/**
 * "Juntar com...": escolhe a etiqueta que fica e confirma. Em dois passos de propósito: juntar não se desfaz, então o
 * segundo passo diz exatamente o que acontece antes de o botão de juntar existir.
 */
export function EtiquetaJuntarDialog({
  origem,
  aberto,
  aoMudar,
}: {
  origem: Etiqueta
  aberto: boolean
  aoMudar: (aberto: boolean) => void
}) {
  const navegar = useNavigate()
  const lista = useEtiquetas(true, aberto)
  const juntar = useJuntarEtiquetas(origem.id)
  const [busca, setBusca] = useState("")
  const [destinoId, setDestinoId] = useState<string | null>(null)
  const [confirmando, setConfirmando] = useState(false)

  const outras = useMemo(
    () => (lista.data ?? []).filter((e) => e.id !== origem.id),
    [lista.data, origem.id]
  )
  const achadas = useMemo(
    () => filtrarPorTipoEBusca(outras, "todos", busca),
    [outras, busca]
  )
  const destino = outras.find((e) => e.id === destinoId) ?? null

  function mudar(valor: boolean) {
    if (juntar.isPending) return
    aoMudar(valor)
    if (!valor) {
      setBusca("")
      setDestinoId(null)
      setConfirmando(false)
      juntar.reset()
    }
  }

  function confirmar() {
    if (!destino) return
    juntar.mutate(destino.id, {
      onSuccess: (resultado) => {
        mudar(false)
        navegar(`/etiquetas/${resultado.id}`)
      },
    })
  }

  return (
    <Dialog open={aberto} onOpenChange={mudar}>
      <DialogContent className="sm:max-w-md">
        {confirmando && destino ? (
          <div className="min-w-0 space-y-4">
            <DialogHeader>
              <DialogTitle>
                {t("pesquisa.etiquetas.juntar.confirmarTitulo", {
                  destino: destino.nome,
                })}
              </DialogTitle>
              <DialogDescription>
                {t("pesquisa.etiquetas.juntar.confirmarDescricao")}
              </DialogDescription>
            </DialogHeader>
            <Aviso icone={<TriangleAlert className="size-4" />} tom="atencao">
              <p>
                <Trans
                  chave="pesquisa.etiquetas.juntar.aviso"
                  params={{ origem: origem.nome, destino: destino.nome }}
                  componentes={{ b: <b className="font-medium" /> }}
                />
              </p>
              {destino.oculta && (
                <p className="mt-2">
                  {t("pesquisa.etiquetas.juntar.destinoOculta", {
                    destino: destino.nome,
                  })}
                </p>
              )}
            </Aviso>
            {juntar.isError && (
              <p role="alert" className="text-sm text-destructive">
                {juntar.error.message}
              </p>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={juntar.isPending}
                onClick={() => setConfirmando(false)}
              >
                {t("pesquisa.etiquetas.juntar.voltar")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={juntar.isPending}
                onClick={confirmar}
                className="gap-2"
              >
                {juntar.isPending ? (
                  <LoaderCircle className="animate-spin" />
                ) : (
                  <Merge />
                )}
                {t("pesquisa.etiquetas.juntar.confirmar", {
                  destino: destino.nome,
                })}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="min-w-0 space-y-4">
            <DialogHeader>
              <DialogTitle>
                {t("pesquisa.etiquetas.juntar.titulo", { origem: origem.nome })}
              </DialogTitle>
              <DialogDescription>
                {t("pesquisa.etiquetas.juntar.descricao", {
                  origem: origem.nome,
                })}
              </DialogDescription>
            </DialogHeader>

            {lista.error && !lista.data ? (
              <ErroDeCarga
                erro={lista.error}
                aoTentar={() => void lista.refetch()}
              />
            ) : lista.isLoading || !lista.data ? (
              <div className="space-y-2">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-11 rounded-lg" />
                ))}
              </div>
            ) : outras.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("pesquisa.etiquetas.juntar.semOutras")}
              </p>
            ) : (
              <>
                <Input
                  type="search"
                  value={busca}
                  onChange={(ev) => setBusca(ev.target.value)}
                  placeholder={t("pesquisa.etiquetas.juntar.buscar")}
                  aria-label={t("pesquisa.etiquetas.juntar.buscarRotulo")}
                  autoComplete="off"
                  className="h-9"
                />
                <fieldset className="min-w-0">
                  <legend className="sr-only">
                    {t("pesquisa.etiquetas.juntar.lista")}
                  </legend>
                  {achadas.length > 0 ? (
                    <ul className="max-h-60 space-y-1.5 overflow-y-auto pr-1">
                      {achadas.map((e) => (
                        <li key={e.id}>
                          <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors hover:bg-accent/60 has-[:checked]:border-brand-soft/60 has-[:checked]:bg-brand/10 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
                            <input
                              type="radio"
                              name="etiqueta-destino"
                              checked={destinoId === e.id}
                              onChange={() => setDestinoId(e.id)}
                              className="size-4 shrink-0 accent-[var(--brand)]"
                            />
                            <IconeDeTipo
                              tipo={e.tipo}
                              className="size-4 shrink-0 text-brand-soft"
                            />
                            <span
                              className="min-w-0 flex-1 truncate"
                              title={e.nome}
                            >
                              {e.nome}
                            </span>
                            <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                              {e.oculta && (
                                <span
                                  title={t("pesquisa.etiquetas.oculta")}
                                  className="inline-flex"
                                >
                                  <EyeOff className="size-3" aria-hidden />
                                  <span className="sr-only">
                                    {t("pesquisa.etiquetas.oculta")}
                                  </span>
                                </span>
                              )}
                              {nomeDoTipoDeEtiqueta(e.tipo)}
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      {t("pesquisa.etiquetas.juntar.nenhuma")}
                    </p>
                  )}
                </fieldset>
              </>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => mudar(false)}
              >
                {t("pesquisa.etiquetas.juntar.cancelar")}
              </Button>
              <Button
                type="button"
                disabled={!destino}
                onClick={() => setConfirmando(true)}
              >
                {t("pesquisa.etiquetas.juntar.continuar")}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
