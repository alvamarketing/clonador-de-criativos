import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  LoaderCircle,
  RefreshCw,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { moedaUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import type { Clone } from "@/modulos/criacao/lib/types"
import type { Publicacao } from "@/modulos/pesquisa/lib/types"
import { urlDaLamina } from "./passo-referencia"

const temPendencia = (texto: string) => /\[PREENCHER\]/i.test(texto)

/** Texto de cada lâmina. O estado começa do que o servidor mandou e só vai ao servidor ao continuar ou sugerir de novo. */
export function PassoTextos({
  clone,
  pub,
  aviso,
  aoVoltar,
  aoContinuar,
}: {
  clone: Clone
  pub: Publicacao
  /** A sugestão de textos falhou na criação do clone. */
  aviso?: string | null
  aoVoltar: () => void
  aoContinuar: () => void
}) {
  const cliente = useQueryClient()
  const [textos, setTextos] = useState<Record<number, string>>(() =>
    Object.fromEntries(clone.plano.map((l) => [l.n, l.texto]))
  )
  const [incluir, setIncluir] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(clone.plano.map((l) => [l.n, l.incluir]))
  )
  const [erro, setErro] = useState<string | null>(null)

  const plano = clone.plano.map((l) => ({
    n: l.n,
    texto: textos[l.n] ?? l.texto,
    incluir: incluir[l.n] ?? l.incluir,
  }))
  const escolhidas = plano.filter((l) => l.incluir)
  const pendentes = escolhidas
    .filter((l) => temPendencia(l.texto))
    .map((l) => l.n)

  const salvar = useMutation({
    mutationFn: () => apiCriacao.editarClone(clone.id, { plano }),
    onSuccess: (c) => {
      cliente.setQueryData(["clone", clone.id], c)
      aoContinuar()
    },
    onError: (e) => setErro(e.message),
  })
  const sugerir = useMutation({
    mutationFn: async () => {
      await apiCriacao.editarClone(clone.id, { plano })
      return apiCriacao.sugerirClone(clone.id)
    },
    // Os campos vêm do clone novo: o pai troca a chave do componente e o estado recomeça dele.
    onSuccess: (c) => cliente.setQueryData(["clone", clone.id], c),
    onError: (e) => setErro(e.message),
  })

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium">
            {t("criacao.textos.titulo")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {aviso
              ? t("criacao.textos.avisoComFalha")
              : t("criacao.textos.avisoSugestao")}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={() => sugerir.mutate()}
          disabled={sugerir.isPending || salvar.isPending}
          className="gap-2"
        >
          {sugerir.isPending ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          {t("criacao.textos.sugerir", { valor: moedaUsd(0.002, 3) })}
        </Button>
      </div>

      {aviso && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
          {aviso}
        </Aviso>
      )}

      <ul className="divide-y rounded-xl border">
        {clone.plano.map((l, i) => {
          const url = urlDaLamina(pub, l.n - 1)
          const faltando = temPendencia(textos[l.n] ?? "")
          return (
            <li
              key={l.n}
              className="grid gap-3 p-4 sm:grid-cols-[80px_minmax(0,1fr)]"
            >
              {url ? (
                <img
                  src={url}
                  alt={t("criacao.textos.altReferencia", { n: l.n })}
                  loading="lazy"
                  className="w-20 rounded-md border"
                />
              ) : (
                <div className="w-20" />
              )}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="eyebrow">
                    {t("criacao.comum.lamina", { n: l.n })}
                  </span>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={incluir[l.n] ?? true}
                      onChange={(e) =>
                        setIncluir({ ...incluir, [l.n]: e.target.checked })
                      }
                      className="size-4 accent-[var(--brand)]"
                    />
                    {t("criacao.textos.gerarLamina")}
                  </label>
                </div>
                <p
                  className="line-clamp-2 text-xs text-muted-foreground"
                  title={l.original}
                >
                  {t("criacao.textos.original", {
                    texto: l.original || t("criacao.textos.semTexto"),
                  })}
                </p>
                <Textarea
                  aria-label={t("criacao.textos.textoAria", { n: l.n })}
                  value={textos[l.n] ?? ""}
                  rows={i === 0 ? 3 : 2}
                  onChange={(e) =>
                    setTextos({ ...textos, [l.n]: e.target.value })
                  }
                  aria-invalid={faltando}
                />
                {faltando && (
                  <p className="text-xs text-warn">
                    {t("criacao.textos.pendenteCampo")}
                  </p>
                )}
                {l.alerta && (
                  <p className="flex items-start gap-2 text-xs text-muted-foreground">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warn" />
                    <span>
                      <span className="eyebrow mr-1.5">
                        {t("criacao.textos.alerta")}
                      </span>
                      {l.alerta}
                    </span>
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {pendentes.length > 0 && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
          {t("criacao.textos.pendentes", {
            lista: pendentes.join(", "),
            count: pendentes.length,
          })}
        </Aviso>
      )}
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" onClick={aoVoltar} className="gap-2">
          <ArrowLeft className="size-4" />
          {t("criacao.comum.voltar")}
        </Button>
        <Button
          onClick={() => salvar.mutate()}
          disabled={escolhidas.length === 0 || salvar.isPending}
          className="gap-2"
        >
          {salvar.isPending ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <ArrowRight className="size-4" />
          )}
          {escolhidas.length
            ? t("criacao.textos.continuarCom", { count: escolhidas.length })
            : t("criacao.textos.escolhaUma")}
        </Button>
      </div>
    </div>
  )
}
