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
import { api, ServidorFora } from "@/lib/api"
import type { Material, TipoMaterial } from "@/lib/types"
import { cn } from "@/lib/utils"

export const NOME_TIPO: Record<TipoMaterial, string> = {
  logo: "Logo",
  foto: "Foto",
  produto: "Produto",
  outro: "Outro",
}
const TIPOS = Object.keys(NOME_TIPO) as TipoMaterial[]

const MAX_BYTES = 15 * 1024 * 1024
const ACEITOS = ["image/jpeg", "image/png", "image/webp"]

interface Falha {
  nome: string
  mensagem: string
}

/** O servidor confere o conteúdo de verdade. Aqui só se barra o que já se vê de longe, para não subir arquivo à toa. */
function problemaLocal(arquivo: File): string | null {
  if (arquivo.size > MAX_BYTES) return "O arquivo passa de 15 MB."
  if (arquivo.type && !ACEITOS.includes(arquivo.type))
    return "Só aceito imagem JPEG, PNG ou WebP."
  return null
}

function fmtTamanho(bytes: number) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`
}

/** Quantos materiais de cada tipo a marca tem. Sem logo é o que mais faz falta, então ganha destaque. */
function Cobertura({ materiais }: { materiais: Material[] }) {
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Materiais por tipo">
      {TIPOS.map((t) => {
        const n = materiais.filter((m) => m.tipo === t).length
        const faltaLogo = t === "logo" && n === 0
        return (
          <li
            key={t}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs tabular-nums",
              n > 0 ? "text-foreground" : "text-muted-foreground",
              faltaLogo && "border-warn/40 text-warn"
            )}
          >
            {faltaLogo && <TriangleAlert className="size-3" aria-hidden />}
            {NOME_TIPO[t]}: {faltaLogo ? "falta" : n === 0 ? "nenhum" : n}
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
            {NOME_TIPO[material.tipo]} · {fmtTamanho(material.bytes)}
          </p>
        </div>
        {!confirmando && (
          <button
            type="button"
            title="Remover"
            aria-label={`Remover ${material.nome}`}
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
            Confirmar remoção?
          </Button>
          <button
            type="button"
            title="Cancelar"
            aria-label="Cancelar a remoção"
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
          await api.enviarMaterial(marcaId, arquivo, tipo)
          enviados++
        } catch (e) {
          falhas.push({
            nome: arquivo.name,
            mensagem: e instanceof Error ? e.message : "Não consegui enviar.",
          })
          if (e instanceof ServidorFora) {
            // Sem servidor, insistir nos próximos só repetiria o erro.
            for (const resto of arquivos.slice(i + 1))
              falhas.push({
                nome: resto.name,
                mensagem: "Não enviado: o servidor parou de responder.",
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
    mutationFn: (id: string) => api.apagarMaterial(id),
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
          Materiais da marca
        </h3>
        <Cobertura materiais={materiais} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Enviar como</span>
        <Select
          value={tipoNovo}
          onValueChange={(v) => setTipoNovo(v as TipoMaterial)}
          disabled={ocupado}
        >
          <SelectTrigger
            className="w-[130px]"
            aria-label="Tipo do material que vai ser enviado"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TIPOS.map((t) => (
              <SelectItem key={t} value={t}>
                {NOME_TIPO[t]}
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
            ? `Enviando ${Math.min(progresso.feitos + 1, progresso.total)} de ${progresso.total}`
            : "Clique para escolher ou arraste as imagens aqui"}
        </span>
        <span className="text-xs text-muted-foreground">
          Pode enviar várias de uma vez. JPEG, PNG ou WebP, até 15 MB cada.
        </span>
      </label>

      {resultado && resultado.enviados > 0 && (
        <p role="status" className="text-sm text-ok">
          {resultado.enviados === 1
            ? "1 imagem enviada."
            : `${resultado.enviados} imagens enviadas.`}
        </p>
      )}
      {resultado && resultado.falhas.length > 0 && (
        <div role="alert" className="space-y-1 text-sm text-destructive">
          <p>
            {resultado.falhas.length === 1
              ? "Não consegui enviar 1 arquivo:"
              : `Não consegui enviar ${resultado.falhas.length} arquivos:`}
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
          Nenhum material ainda. Comece pelo logo.
        </p>
      )}
      {remover.isError && (
        <p role="alert" className="text-sm text-destructive">
          Não consegui remover: {remover.error.message}
        </p>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        As fotos ficam só no seu servidor. O clone usa o primeiro logo e até 2
        fotos ou produtos. O tipo Outro fica guardado e não entra nas imagens.
      </p>
    </section>
  )
}
