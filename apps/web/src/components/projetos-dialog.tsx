import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Archive, ArchiveRestore, LoaderCircle, Pencil, Plus } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import type { Projeto } from "@/lib/types"
import { useProjetos } from "./projeto-provider"

export type ModoDoDialogo = "novo" | "gerenciar"

const NOME_MAX = 60

/** Campo de nome com botão. Serve para criar um projeto e para renomear. */
function FormularioDeNome({
  inicial,
  rotuloBotao,
  carregando,
  erro,
  aoEnviar,
  aoCancelar,
  autoFoco,
}: {
  inicial: string
  rotuloBotao: string
  carregando: boolean
  erro: string | null
  aoEnviar: (nome: string) => void
  aoCancelar?: () => void
  autoFoco?: boolean
}) {
  const [nome, setNome] = useState(inicial)
  const valido = nome.trim().length > 0 && nome.trim().length <= NOME_MAX
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valido && !carregando) aoEnviar(nome.trim())
      }}
    >
      <div className="flex gap-2">
        <Input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          maxLength={NOME_MAX}
          placeholder={t("nucleo.projeto.nomeExemplo")}
          aria-label={t("nucleo.projeto.nomeRotulo")}
          autoFocus={autoFoco}
          disabled={carregando}
        />
        <Button type="submit" disabled={!valido || carregando} className="gap-1.5">
          {carregando && <LoaderCircle className="animate-spin" />}
          {rotuloBotao}
        </Button>
        {aoCancelar && (
          <Button type="button" variant="ghost" onClick={aoCancelar} disabled={carregando}>
            {t("nucleo.projeto.cancelar")}
          </Button>
        )}
      </div>
      {erro && (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      )}
    </form>
  )
}

function Linha({ projeto, atualId }: { projeto: Projeto; atualId: string | undefined }) {
  const cliente = useQueryClient()
  const { ativos, trocar } = useProjetos()
  const [editando, setEditando] = useState(false)
  const ajustar = useMutation({
    mutationFn: (ajuste: { nome?: string; arquivado?: boolean }) => api.ajustarProjeto(projeto.id, ajuste),
    onSuccess: async (_novo, ajuste) => {
      await cliente.invalidateQueries({ queryKey: ["projetos"] })
      setEditando(false)
      // Arquivou o projeto em que está: segue para o primeiro que continua ativo.
      if (ajuste.arquivado === true && projeto.id === atualId) {
        const outro = ativos.find((p) => p.id !== projeto.id)
        if (outro) trocar(outro.id)
      }
    },
  })
  const unicoAtivo = !projeto.arquivado && ativos.length <= 1

  return (
    <li className="space-y-2 rounded-lg border p-3">
      {editando ? (
        <FormularioDeNome
          inicial={projeto.nome}
          rotuloBotao={t("nucleo.projeto.salvar")}
          carregando={ajustar.isPending}
          erro={ajustar.error?.message ?? null}
          aoEnviar={(nome) => ajustar.mutate({ nome })}
          aoCancelar={() => {
            ajustar.reset()
            setEditando(false)
          }}
          autoFoco
        />
      ) : (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <span className="min-w-0 truncate font-medium">{projeto.nome}</span>
            {projeto.principal && <Badge variant="outline">{t("nucleo.projeto.principal")}</Badge>}
            {projeto.arquivado && <Badge variant="secondary">{t("nucleo.projeto.arquivadoSelo")}</Badge>}
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">{t("nucleo.projeto.gasto", { valor: fmtUsd(projeto.gastoUsd) })}</span>
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="icon-sm" title={t("nucleo.projeto.renomear")} aria-label={t("nucleo.projeto.renomear")} onClick={() => setEditando(true)}>
              <Pencil />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              title={projeto.arquivado ? t("nucleo.projeto.desarquivar") : unicoAtivo ? t("nucleo.projeto.ultimoAtivoDica") : t("nucleo.projeto.arquivar")}
              aria-label={projeto.arquivado ? t("nucleo.projeto.desarquivar") : t("nucleo.projeto.arquivar")}
              disabled={ajustar.isPending || unicoAtivo}
              onClick={() => ajustar.mutate({ arquivado: !projeto.arquivado })}
            >
              {ajustar.isPending ? <LoaderCircle className="animate-spin" /> : projeto.arquivado ? <ArchiveRestore /> : <Archive />}
            </Button>
          </div>
        </div>
      )}
      {!editando && ajustar.error && (
        <p role="alert" className="text-sm text-destructive">
          {ajustar.error.message}
        </p>
      )}
    </li>
  )
}

/** Criar um projeto novo, ou ver todos (inclusive os arquivados) para renomear, arquivar e desarquivar. */
export function ProjetosDialog({ modo, aoMudarModo }: { modo: ModoDoDialogo | null; aoMudarModo: (m: ModoDoDialogo | null) => void }) {
  const cliente = useQueryClient()
  const { projetos, atual, trocar } = useProjetos()
  const criar = useMutation({
    mutationFn: (nome: string) => api.criarProjeto(nome),
    onSuccess: async (novo) => {
      await cliente.invalidateQueries({ queryKey: ["projetos"] })
      aoMudarModo(null)
      trocar(novo.id)
    },
  })
  const aberto = modo !== null
  const mudar = (v: boolean) => {
    if (!v) {
      criar.reset()
      aoMudarModo(null)
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={mudar}>
      <DialogContent className="sm:max-w-lg">
        {modo === "novo" ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("nucleo.projeto.novoTitulo")}</DialogTitle>
              <DialogDescription>{t("nucleo.projeto.novoTexto")}</DialogDescription>
            </DialogHeader>
            <FormularioDeNome
              inicial=""
              rotuloBotao={t("nucleo.projeto.criar")}
              carregando={criar.isPending}
              erro={criar.error?.message ?? null}
              aoEnviar={(nome) => criar.mutate(nome)}
              autoFoco
            />
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("nucleo.projeto.gerenciarTitulo")}</DialogTitle>
              <DialogDescription>{t("nucleo.projeto.gerenciarTexto")}</DialogDescription>
            </DialogHeader>
            <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
              {projetos.map((p) => (
                <Linha key={p.id} projeto={p} atualId={atual?.id} />
              ))}
            </ul>
            <p className="text-xs leading-relaxed text-muted-foreground">{t("nucleo.projeto.arquivarAviso")}</p>
            <Button type="button" variant="outline" className="gap-1.5 self-start" onClick={() => aoMudarModo("novo")}>
              <Plus />
              {t("nucleo.projeto.novo")}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
