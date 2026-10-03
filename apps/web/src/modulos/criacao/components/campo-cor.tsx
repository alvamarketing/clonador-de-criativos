import { Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { t } from "@/lib/i18n"

/** O servidor só aceita cor neste formato. */
export const HEX = /^#[0-9a-fA-F]{6}$/
export const MAX_CORES = 6

/** Uma cor da marca: quadrado que abre o seletor, campo para digitar o código e botão de tirar. */
export function CampoCor({
  cor,
  indice,
  aoMudar,
  aoTirar,
}: {
  cor: string
  indice: number
  aoMudar: (v: string) => void
  aoTirar: () => void
}) {
  const valida = HEX.test(cor)
  return (
    <span className="inline-flex items-center gap-2 rounded-lg border p-1.5">
      <label
        className="relative block size-9 shrink-0 cursor-pointer overflow-hidden rounded-md border"
        style={{
          background: valida
            ? cor
            : "repeating-linear-gradient(45deg, #333 0 4px, #555 4px 8px)",
        }}
        title={t("criacao.cor.escolher")}
      >
        <input
          type="color"
          value={valida ? cor : "#000000"}
          aria-label={t("criacao.cor.escolherN", { n: indice + 1 })}
          onChange={(e) => aoMudar(e.target.value)}
          className="absolute inset-0 size-full cursor-pointer opacity-0"
        />
      </label>
      <Input
        value={cor}
        onChange={(e) =>
          aoMudar(
            e.target.value.startsWith("#")
              ? e.target.value
              : `#${e.target.value}`
          )
        }
        maxLength={7}
        spellCheck={false}
        aria-label={t("criacao.cor.codigoN", { n: indice + 1 })}
        aria-invalid={!valida}
        placeholder="#B5532F"
        className="h-9 w-28 font-mono text-xs"
      />
      <button
        type="button"
        aria-label={t("criacao.cor.tirarN", { n: indice + 1 })}
        title={t("criacao.cor.tirar")}
        onClick={aoTirar}
        className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground"
      >
        <Trash2 className="size-3.5" />
      </button>
    </span>
  )
}

/** Lista de cores da marca, com o botão de adicionar (até 6). */
export function EditorDeCores({
  cores,
  aoMudar,
}: {
  cores: string[]
  aoMudar: (cores: string[]) => void
}) {
  return (
    <div className="space-y-2">
      <span className="text-xs text-muted-foreground">
        {t("criacao.cor.titulo", { max: MAX_CORES })}
      </span>
      <p className="text-xs text-muted-foreground">
        {t("criacao.cor.dica")}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {cores.map((cor, i) => (
          <CampoCor
            key={i}
            cor={cor}
            indice={i}
            aoMudar={(v) => aoMudar(cores.map((c, j) => (j === i ? v : c)))}
            aoTirar={() => aoMudar(cores.filter((_, j) => j !== i))}
          />
        ))}
        {cores.length < MAX_CORES && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => aoMudar([...cores, "#286EEA"])}
            className="gap-1.5"
          >
            <Plus className="size-3.5" />
            {t("criacao.cor.adicionar")}
          </Button>
        )}
      </div>
    </div>
  )
}
