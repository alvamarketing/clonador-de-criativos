import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { LoaderCircle, Trash2, TriangleAlert, Upload, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { apiCriacao } from "@/modulos/criacao/lib/api"
import { ServidorFora } from "@/lib/api"
import type { Material, TipoMaterial } from "@/modulos/criacao/lib/types"
import { localeAtual, t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Chave do nome de cada tipo de material. */
const CHAVE_TIPO: Record<TipoMaterial, string> = {
  logo: "criacao.tipo.logo",
  foto: "criacao.tipo.foto",
  produto: "criacao.tipo.produto",
  outro: "criacao.tipo.outro",
}
export const TIPOS = Object.keys(CHAVE_TIPO) as TipoMaterial[]

/** O nome do tipo de material, no idioma do app. */
export const nomeDoTipo = (tipo: TipoMaterial) => t(CHAVE_TIPO[tipo])

const MAX_BYTES = 15 * 1024 * 1024
const ACEITOS = ["image/jpeg", "image/png", "image/webp"]

interface Falha {
  nome: string
  mensagem: string
}

/** O servidor confere o conteúdo de verdade. Aqui só se barra o que já se vê de longe, para não subir arquivo à toa. */
function problemaLocal(arquivo: File): string | null {
  if (arquivo.size > MAX_BYTES) return t("criacao.materiais.grande")
  if (arquivo.type && !ACEITOS.includes(arquivo.type))
    return t("criacao.materiais.soImagens")
  return null
}

function fmtTamanho(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  const mb = new Intl.NumberFormat(localeAtual(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(bytes / (1024 * 1024))
  return `${mb} MB`
}

/** Quantos materiais de cada tipo a marca tem. Sem logo é o que mais faz falta, então ganha destaque. */
function Cobertura({ materiais }: { materiais: Material[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label={t("criacao.materiais.cobertura")}>
      {TIPOS.map((tipo) => {
        const n = materiais.filter((m) => m.tipo === tipo).length
        const faltaLogo = tipo === "logo" && n === 0
        return (
          <li
            key={tipo}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs tabular-nums",
              n > 0 ? "text-foreground" : "text-muted-foreground",
              faltaLogo && "border-warn/40 text-warn"
            )}
          >
            {faltaLogo && <TriangleAlert className="size-3" aria-hidden />}
            {faltaLogo
              ? t("criacao.materiais.coberturaFalta", { tipo: nomeDoTipo(tipo) })
              : n === 0
                ? t("criacao.materiais.coberturaNenhum", { tipo: nomeDoTipo(tipo) })
                : t("criacao.materiais.coberturaN", { tipo: nomeDoTipo(tipo), n })}
          </li>
        )
      })}
    </ul>
  )
}

function Miniatura({
  material,
  confirmando,
  ocupado,
  aoPedirRemocao,
  aoCancelar,
  aoConfirmar,
}: {
  material: Material
  confirmando: boolean
  ocupado: boolean
  aoPedirRemocao: () => void
  aoCancelar: () => void
  aoConfirmar: () => void
}) {
  return (
    <li className="space-y-1.5">
      <img
        src={`/api/materiais/${material.id}/arquivo`}
        alt={material.nome}
        loading="lazy"
        className="aspect-square w-full rounded-lg border bg-card object-contain"
      />
      <div className="flex items-start justify-between gap-1">
        <div className="min-w-0">
          <p className="truncate text-xs" title={material.nome}>
            {material.nome}
          </p>
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {nomeDoTipo(material.tipo)} · {fmtTamanho(material.bytes)}
          </p>
        </div>
        {!confirmando && (
          <button
            type="button"
            title={t("criacao.materiais.remover")}
            aria-label={t("criacao.materiais.removerN", { nome: material.nome })}
            disabled={ocupado}
            onClick={aoPedirRemocao}
            className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-destructive disabled:opacity-50"
          >
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
      {confirmando && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="destructive"
            size="xs"
            disabled={ocupado}
            onClick={aoConfirmar}
            className="gap-1"
          >
            {ocupado && <LoaderCircle className="animate-spin" />}
            {t("criacao.comum.confirmarRemocao")}
          </Button>
          <button
            type="button"
            title={t("criacao.comum.cancelar")}
            aria-label={t("criacao.materiais.cancelarRemocao")}
            disabled={ocupado}
            onClick={aoCancelar}
            className="grid size-6 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}
    </li>
  )
}

/** Cobertura, envio (clique ou arrastar) e miniaturas dos materiais de uma marca já salva. */
export function MateriaisMarca({
  marcaId,
  materiais,
}: {
  marcaId: string
  materiais: Material[]
}) {
  const cliente = useQueryClient()
  const [tipoNovo, setTipoNovo] = useState<TipoMaterial>("logo")
  const [arrastando, setArrastando] = useState(false)
  const [progresso, setProgresso] = useState<{
    feitos: number
    total: number
  } | null>(null)
  const [resultado, setResultado] = useState<{
    enviados: number
    falhas: Falha[]
  } | null>(null)
  const [confirmando, setConfirmando] = useState<string | null>(null)

  const atualizar = () => {
    void cliente.invalidateQueries({ queryKey: ["marcas"] })
    void cliente.invalidateQueries({ queryKey: ["marca", marcaId] })
  }

  const enviar = useMutation({
    mutationFn: async ({
      arquivos,
      tipo,
    }: {
      arquivos: File[]
      tipo: TipoMaterial
    }) => {
      const falhas: Falha[] = []
      let enviados = 0
      for (const [i, arquivo] of arquivos.entries()) {
        setProgresso({ feitos: i, total: arquivos.length })
        const problema = problemaLocal(arquivo)
        if (problema) {
          falhas.push({ nome: arquivo.name, mensagem: problema })
          continue
        }
        try {
          await apiCriacao.enviarMaterial(marcaId, arquivo, tipo)
          enviados++
        } catch (e) {
          falhas.push({
            nome: arquivo.name,
            mensagem:
              e instanceof Error ? e.message : t("criacao.materiais.falhaEnviar"),
          })
          if (e instanceof ServidorFora) {
            // Sem servidor, insistir nos próximos só repetiria o erro.
            for (const resto of arquivos.slice(i + 1))
              falhas.push({
                nome: resto.name,
                mensagem: t("criacao.materiais.servidorParou"),
              })
            break
          }
        }
      }
      return { enviados, falhas }
    },
    onSuccess: (r) => setResultado(r),
    onSettled: () => {
      setProgresso(null)
      atualizar()
    },
  })

  const remover = useMutation({
    mutationFn: (id: string) => apiCriacao.apagarMaterial(id),
    onSuccess: () => {
      setConfirmando(null)
      atualizar()
    },
  })

  const ocupado = enviar.isPending
  const iniciar = (arquivos: File[]) => {
    if (arquivos.length === 0 || ocupado) return
    setResultado(null)
    enviar.mutate({ arquivos, tipo: tipoNovo })
  }

  return (
    <section className="space-y-4" aria-labelledby="materiais-titulo">
      <div className="space-y-2">
        <h3 id="materiais-titulo" className="eyebrow">
          {t("criacao.materiais.titulo")}
        </h3>
        <Cobertura materiais={materiais} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">
          {t("criacao.materiais.enviarComo")}
        </span>
        <Select
          value={tipoNovo}
          onValueChange={(v) => setTipoNovo(v as TipoMaterial)}
          disabled={ocupado}
        >
          <SelectTrigger
            className="w-[130px]"
            aria-label={t("criacao.materiais.tipoAria")}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TIPOS.map((tipo) => (
              <SelectItem key={tipo} value={tipo}>
                {nomeDoTipo(tipo)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <label
        onDragOver={(ev) => {
          ev.preventDefault()
          if (!ocupado) setArrastando(true)
        }}
        onDragLeave={(ev) => {
          const para = ev.relatedTarget
          if (!(para instanceof Node) || !ev.currentTarget.contains(para))
            setArrastando(false)
        }}
        onDrop={(ev) => {
          ev.preventDefault()
          setArrastando(false)
          iniciar(Array.from(ev.dataTransfer.files))
        }}
        className={cn(
          "flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-dashed p-6 text-center text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
          arrastando ? "border-brand bg-brand/10" : "hover:bg-accent/40",
          ocupado && "pointer-events-none opacity-60"
        )}
      >
        <input
          type="file"
          multiple
          accept={ACEITOS.join(",")}
          disabled={ocupado}
          onChange={(ev) => {
            const arquivos = Array.from(ev.target.files ?? [])
            // Limpa o campo para a mesma imagem poder ser escolhida de novo.
            ev.target.value = ""
            iniciar(arquivos)
          }}
          className="sr-only"
        />
        {ocupado ? (
          <LoaderCircle className="size-5 animate-spin text-brand-soft" />
        ) : (
          <Upload className="size-5 text-brand-soft" />
        )}
        <span className="font-medium">
          {ocupado && progresso
            ? t("criacao.materiais.enviando", {
                n: Math.min(progresso.feitos + 1, progresso.total),
                total: progresso.total,
              })
            : t("criacao.materiais.escolher")}
        </span>
        <span className="text-xs text-muted-foreground">
          {t("criacao.materiais.dica")}
        </span>
      </label>

      {resultado && resultado.enviados > 0 && (
        <p role="status" className="text-sm text-ok">
          {t("criacao.materiais.enviadas", { count: resultado.enviados })}
        </p>
      )}
      {resultado && resultado.falhas.length > 0 && (
        <div role="alert" className="space-y-1 text-sm text-destructive">
          <p>
            {t("criacao.materiais.falhas", { count: resultado.falhas.length })}
          </p>
          <ul className="space-y-0.5 text-xs">
            {resultado.falhas.map((f, i) => (
              <li key={i} className="break-words">
                <b className="font-medium">{f.nome}</b>: {f.mensagem}
              </li>
            ))}
          </ul>
        </div>
      )}

      {materiais.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {materiais.map((m) => (
            <Miniatura
              key={m.id}
              material={m}
              confirmando={confirmando === m.id}
              ocupado={remover.isPending}
              aoPedirRemocao={() => {
                remover.reset()
                setConfirmando(m.id)
              }}
              aoCancelar={() => setConfirmando(null)}
              aoConfirmar={() => remover.mutate(m.id)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          {t("criacao.materiais.semMaterial")}
        </p>
      )}
      {remover.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t("criacao.materiais.falhaRemover", { erro: remover.error.message })}
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        {t("criacao.materiais.nota")}
      </p>
    </section>
  )
}
