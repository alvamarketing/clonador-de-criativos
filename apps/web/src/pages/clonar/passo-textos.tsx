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
import { api } from "@/lib/api"
import type { Clone, Publicacao } from "@/lib/types"
import { urlDaLamina } from "./passo-referencia"

const temPendencia = (t: string) => /\[PREENCHER\]/i.test(t)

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
    mutationFn: () => api.editarClone(clone.id, { plano }),
    onSuccess: (c) => {
      cliente.setQueryData(["clone", clone.id], c)
      aoContinuar()
    },
    onError: (e) => setErro(e.message),
  })
  const sugerir = useMutation({
    mutationFn: async () => {
      await api.editarClone(clone.id, { plano })
      return api.sugerirClone(clone.id)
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
            O que vai escrito em cada lâmina
          </h2>
          <p className="text-sm text-muted-foreground">
            {aviso
              ? "Edite o texto de cada lâmina. Ainda não gastou nada com imagem."
              : "Sugestão da IA a partir da ideia do post original e da sua marca. Corrija à vontade: ainda não gastou nada com imagem."}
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
          Sugerir de novo · cerca de US$ 0,002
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
                  alt={`Lâmina ${l.n} da referência`}
                  loading="lazy"
                  className="w-20 rounded-md border"
                />
              ) : (
                <div className="w-20" />
              )}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="eyebrow">Lâmina {l.n}</span>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={incluir[l.n] ?? true}
                      onChange={(e) =>
                        setIncluir({ ...incluir, [l.n]: e.target.checked })
                      }
                      className="size-4 accent-[var(--brand)]"
                    />
                    Gerar esta lâmina
                  </label>
                </div>
                <p
                  className="line-clamp-2 text-xs text-muted-foreground"
                  title={l.original}
                >
                  Original: {l.original || "(sem texto)"}
                </p>
                <Textarea
                  aria-label={`Texto da lâmina ${l.n}`}
                  value={textos[l.n] ?? ""}
                  rows={i === 0 ? 3 : 2}
                  onChange={(e) =>
                    setTextos({ ...textos, [l.n]: e.target.value })
                  }
                  aria-invalid={faltando}
                />
                {faltando && (
                  <p className="text-xs text-warn">
                    Tem campo marcado como [PREENCHER]. Complete com o dado real
                    da marca.
                  </p>
                )}
                {l.alerta && (
                  <p className="flex items-start gap-2 text-xs text-muted-foreground">
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-warn" />
                    <span>
                      <span className="eyebrow mr-1.5">alerta informativo</span>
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
          Preencha o que está marcado como [PREENCHER] na lâmina{" "}
          {pendentes.join(", ")}, ou tire a lâmina da geração.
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
          Voltar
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
            ? `Continuar com ${escolhidas.length} lâmina${escolhidas.length > 1 ? "s" : ""}`
            : "Escolha ao menos uma lâmina"}
        </Button>
      </div>
    </div>
  )
}
