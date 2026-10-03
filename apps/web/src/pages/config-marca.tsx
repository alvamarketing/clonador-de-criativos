import { useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { ImageUp, LoaderCircle, RotateCcw, Trash2 } from "lucide-react"
import { NOME_PADRAO, useAparencia } from "@/components/aparencia-provider"
import { Logo } from "@/components/logo"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import { t } from "@/lib/i18n"
import { prepararLogo } from "@/lib/logo"
import type { Aparencia } from "@/lib/types"

type Aviso = { tipo: "ok" | "erro"; texto: string } | null

function Mensagem({ aviso }: { aviso: Aviso }) {
  if (!aviso) return null
  return (
    <p role={aviso.tipo === "erro" ? "alert" : "status"} className={aviso.tipo === "ok" ? "text-sm text-ok" : "text-sm text-destructive"}>
      {aviso.texto}
    </p>
  )
}

/** Como o topo do menu vai ficar, com o nome que está sendo digitado. */
function PreviaDoMenu({ nome, logoUrl }: { nome: string; logoUrl: string | null }) {
  return (
    <div className="w-60 max-w-full rounded-xl border bg-sidebar p-4">
      <div className="flex items-center gap-2.5">
        {logoUrl ? <img src={logoUrl} alt="" className="size-7 rounded-md object-contain" /> : <Logo />}
        <span className="truncate text-[17px] font-semibold tracking-tight">{nome.trim() || NOME_PADRAO}</span>
      </div>
    </div>
  )
}

export function AbaMarca() {
  const cliente = useQueryClient()
  const { nome, cor, logoUrl } = useAparencia()
  const [rascunho, setRascunho] = useState<string | null>(null)
  const [avisoNome, setAvisoNome] = useState<Aviso>(null)
  const [avisoLogo, setAvisoLogo] = useState<Aviso>(null)
  const [confirmando, setConfirmando] = useState(false)
  const arquivo = useRef<HTMLInputElement>(null)

  const campo = rascunho ?? nome
  const mudou = campo.trim() !== nome && campo.trim().length > 0

  const guardar = (r: Aparencia) => cliente.setQueryData(["aparencia"], r)

  const salvarNome = useMutation({
    mutationFn: (v: string) => api.salvarAparencia({ nome: v }),
    onSuccess: (r) => {
      guardar(r)
      setRascunho(null)
      setAvisoNome({ tipo: "ok", texto: t("nucleo.marca.nome.salvo") })
    },
    onError: (e) => setAvisoNome({ tipo: "erro", texto: e.message }),
  })

  const enviarLogo = useMutation({
    mutationFn: async (f: File) => api.enviarLogo(await prepararLogo(f)),
    onSuccess: (r) => {
      guardar(r)
      setAvisoLogo({ tipo: "ok", texto: t("nucleo.marca.logo.salvo") })
    },
    onError: (e) => setAvisoLogo({ tipo: "erro", texto: e.message }),
  })

  const tirarLogo = useMutation({
    mutationFn: () => api.removerLogo(),
    onSuccess: (r) => {
      guardar(r)
      setAvisoLogo({ tipo: "ok", texto: t("nucleo.marca.logo.removido") })
    },
    onError: (e) => setAvisoLogo({ tipo: "erro", texto: e.message }),
  })

  const restaurar = useMutation({
    mutationFn: () => api.restaurarAparencia(),
    onSuccess: (r) => {
      guardar(r)
      setRascunho(null)
      setConfirmando(false)
      setAvisoNome({ tipo: "ok", texto: t("nucleo.marca.padrao.restaurado") })
      setAvisoLogo(null)
    },
    onError: (e) => {
      setConfirmando(false)
      setAvisoNome({ tipo: "erro", texto: e.message })
    },
  })

  const personalizado = nome !== NOME_PADRAO || logoUrl !== null || cor !== null

  return (
    <div className="space-y-4">
      <section className="surface space-y-4 p-5" aria-labelledby="mc-nome">
        <div className="space-y-1">
          <h2 id="mc-nome" className="text-lg font-medium">
            {t("nucleo.marca.nome.titulo")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("nucleo.marca.nome.descricao", { padrao: NOME_PADRAO })}</p>
        </div>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (mudou) salvarNome.mutate(campo.trim())
          }}
        >
          <div className="space-y-1.5">
            <label htmlFor="mc-nome-campo" className="eyebrow">
              {t("nucleo.marca.nome.campo")}
            </label>
            <Input
              id="mc-nome-campo"
              value={campo}
              onChange={(e) => {
                setRascunho(e.target.value)
                setAvisoNome(null)
              }}
              maxLength={40}
              className="w-64 max-w-full"
            />
          </div>
          <Button type="submit" disabled={!mudou || salvarNome.isPending} className="h-9 gap-2 px-3">
            {salvarNome.isPending && <LoaderCircle className="size-4 animate-spin" />}
            {t("nucleo.marca.nome.salvar")}
          </Button>
        </form>
        <PreviaDoMenu nome={campo} logoUrl={logoUrl} />
        <Mensagem aviso={avisoNome} />
      </section>

      <section className="surface space-y-4 p-5" aria-labelledby="mc-logo">
        <div className="space-y-1">
          <h2 id="mc-logo" className="text-lg font-medium">
            {t("nucleo.marca.logo.titulo")}
          </h2>
          <p className="text-sm text-muted-foreground">{t("nucleo.marca.logo.descricao")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="grid size-16 place-items-center rounded-xl border bg-background/50">
            {logoUrl ? <img src={logoUrl} alt={t("nucleo.marca.logo.atual")} className="size-12 object-contain" /> : <Logo tamanho={36} />}
          </div>
          <input
            ref={arquivo}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            tabIndex={-1}
            aria-label={t("nucleo.marca.logo.escolherArquivo")}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ""
              if (f) {
                setAvisoLogo(null)
                enviarLogo.mutate(f)
              }
            }}
          />
          <Button type="button" variant="outline" className="h-9 gap-2 px-3" disabled={enviarLogo.isPending} onClick={() => arquivo.current?.click()}>
            {enviarLogo.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <ImageUp className="size-4" />}
            {logoUrl ? t("nucleo.marca.logo.trocar") : t("nucleo.marca.logo.enviar")}
          </Button>
          {logoUrl && (
            <Button type="button" variant="ghost" className="h-9 gap-2 px-3" disabled={tirarLogo.isPending} onClick={() => tirarLogo.mutate()}>
              <Trash2 className="size-4" />
              {t("nucleo.marca.logo.remover")}
            </Button>
          )}
        </div>
        <Mensagem aviso={avisoLogo} />
      </section>

      <section className="surface space-y-3 p-5" aria-labelledby="mc-padrao">
        <h2 id="mc-padrao" className="text-lg font-medium">
          {t("nucleo.marca.padrao.titulo")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("nucleo.marca.padrao.descricao")}</p>
        {confirmando ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">{t("nucleo.marca.padrao.certeza")}</span>
            <Button type="button" variant="destructive" className="h-9 px-3" disabled={restaurar.isPending} onClick={() => restaurar.mutate()}>
              {restaurar.isPending && <LoaderCircle className="size-4 animate-spin" />}
              {t("nucleo.marca.padrao.sim")}
            </Button>
            <Button type="button" variant="ghost" className="h-9 px-3" onClick={() => setConfirmando(false)}>
              {t("nucleo.marca.padrao.cancelar")}
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" className="h-9 gap-2 px-3" disabled={!personalizado} onClick={() => setConfirmando(true)}>
            <RotateCcw className="size-4" />
            {t("nucleo.marca.padrao.restaurar")}
          </Button>
        )}
      </section>
    </div>
  )
}
