import { useState, type DragEvent } from "react"
import {
  FileArchive,
  Info,
  LoaderCircle,
  ShieldCheck,
  TriangleAlert,
  Upload,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Os passos para exportar do Instagram, na ordem das telas do aplicativo. Cada texto está no dicionário. */
const PASSOS = [
  "gosto.importar.passo1",
  "gosto.importar.passo2",
  "gosto.importar.passo3",
  "gosto.importar.passo4",
  "gosto.importar.passo5",
] as const

/** A área de soltar o .zip: clique ou arrastar. O campo de arquivo fica escondido só para os olhos (continua no teclado: o foco aparece na área). */
function AreaDeSoltar({
  aoEscolher,
}: {
  aoEscolher: (arquivo: File, quantos?: number) => void
}) {
  const [arrastando, setArrastando] = useState(false)

  function soltou(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault()
    setArrastando(false)
    // Vários arquivos: vale o primeiro, e a página avisa que os outros ficaram de fora.
    const arquivo = e.dataTransfer.files[0]
    if (arquivo) aoEscolher(arquivo, e.dataTransfer.files.length)
  }

  return (
    <label
      data-area-de-soltar
      onDragOver={(e) => {
        e.preventDefault()
        setArrastando(true)
      }}
      onDragLeave={() => setArrastando(false)}
      onDrop={soltou}
      className={cn(
        "flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors *:pointer-events-none focus-within:ring-3 focus-within:ring-ring/50 hover:bg-accent/40",
        arrastando && "border-brand bg-brand/10"
      )}
    >
      <input
        type="file"
        accept=".zip,application/zip,application/x-zip-compressed"
        className="sr-only"
        onChange={(e) => {
          const arquivo = e.target.files?.[0]
          // Zera o campo: escolher o mesmo arquivo de novo (depois de um erro) volta a disparar a escolha.
          e.target.value = ""
          if (arquivo) aoEscolher(arquivo)
        }}
      />
      <span className="grid size-11 place-items-center rounded-full border bg-accent text-brand-soft">
        <Upload className="size-5" aria-hidden />
      </span>
      <span className="font-medium">{t("gosto.importar.soltar")}</span>
      <span className="text-sm text-muted-foreground">
        {t("gosto.importar.ouClique")}
      </span>
    </label>
  )
}

/**
 * O que aparece enquanto não há arquivo: o passo a passo para exportar do Instagram, a área de soltar o .zip e a frase de privacidade.
 * O erro do servidor (ou do arquivo escolhido) aparece aqui mesmo, no cartão. Enviar é grátis.
 */
export function ImportarCartao({
  aoEscolher,
  enviando,
  erro,
  aviso,
  nomeDoProjeto,
}: {
  aoEscolher: (arquivo: File, quantos?: number) => void
  enviando: boolean
  erro: string | null
  /** Aviso que não é erro (por exemplo, "só o primeiro arquivo foi usado"). */
  aviso: string | null
  nomeDoProjeto: string | null
}) {
  return (
    <section className="surface space-y-5 p-5 sm:p-6" aria-busy={enviando}>
      <div className="space-y-1.5">
        <h2 className="flex items-center gap-2 text-lg font-medium">
          <FileArchive className="size-5 text-brand-soft" aria-hidden />
          {t("gosto.importar.titulo")}
        </h2>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t("gosto.importar.descricao")}
        </p>
        {nomeDoProjeto && (
          <p className="text-xs text-muted-foreground">
            {t("gosto.importar.doProjeto", { nome: nomeDoProjeto })}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <p className="eyebrow">{t("gosto.importar.comoExportar")}</p>
        <ol className="space-y-2 text-sm">
          {PASSOS.map((chave, i) => (
            <li key={chave} className="flex items-start gap-3">
              <span
                aria-hidden
                className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border bg-accent text-[11px] font-medium text-brand-soft"
              >
                {i + 1}
              </span>
              <span className="min-w-0 leading-relaxed">{t(chave)}</span>
            </li>
          ))}
        </ol>
      </div>

      {enviando ? (
        <div
          role="status"
          className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-6 text-center"
        >
          <LoaderCircle
            className="size-6 animate-spin text-brand-soft"
            aria-hidden
          />
          <p className="font-medium">{t("gosto.importar.lendo")}</p>
          <p className="max-w-md text-sm text-muted-foreground">
            {t("gosto.importar.lendoNota")}
          </p>
        </div>
      ) : (
        <AreaDeSoltar aoEscolher={aoEscolher} />
      )}

      {aviso && (
        <Aviso icone={<Info className="size-4" />}>
          <span>{aviso}</span>
        </Aviso>
      )}

      {erro && (
        <Aviso icone={<TriangleAlert className="size-4" />} tom="perigo">
          <span role="alert">{erro}</span>
        </Aviso>
      )}

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" aria-hidden />
        {t("gosto.importar.privacidade")}
      </p>
    </section>
  )
}
