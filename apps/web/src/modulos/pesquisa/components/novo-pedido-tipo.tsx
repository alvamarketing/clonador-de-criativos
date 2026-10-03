import { Megaphone, Radar, Sprout, type LucideIcon } from "lucide-react"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { TipoNovo } from "./novo-pedido-validacao"

/** `titulo` e `texto` guardam a chave do dicionário: quem desenha traduz na hora. */
const OPCOES: {
  id: TipoNovo
  titulo: string
  texto: string
  icone: LucideIcon
}[] = [
  {
    id: "palavra",
    titulo: "pesquisa.novo.tipo.palavra.titulo",
    texto: "pesquisa.novo.tipo.palavra.texto",
    icone: Megaphone,
  },
  {
    id: "site",
    titulo: "pesquisa.novo.tipo.site.titulo",
    texto: "pesquisa.novo.tipo.site.texto",
    icone: Radar,
  },
  {
    id: "perfil",
    titulo: "pesquisa.novo.tipo.perfil.titulo",
    texto: "pesquisa.novo.tipo.perfil.texto",
    icone: Sprout,
  },
]

/** Escolha do tipo de pesquisa. São botões de rádio de verdade: o teclado troca com as setas. */
export function NovoPedidoTipo({
  tipo,
  aoTrocar,
}: {
  tipo: TipoNovo
  aoTrocar: (novo: TipoNovo) => void
}) {
  return (
    // As três opções só ficam lado a lado quando a coluna do formulário tem espaço; senão empilham (a janela não decide, a coluna decide).
    <div className="@container">
      <div
        role="radiogroup"
        aria-label={t("pesquisa.novo.tipoDePesquisa")}
        className="grid grid-cols-1 gap-2.5 @lg:grid-cols-3"
      >
        {OPCOES.map((o) => (
          <label
            key={o.id}
            className={cn(
              "flex cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 transition-colors hover:bg-accent/40",
              "has-[:checked]:border-brand has-[:checked]:bg-brand/10 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
            )}
          >
            <input
              type="radio"
              name="tipo-pesquisa"
              value={o.id}
              checked={tipo === o.id}
              onChange={() => aoTrocar(o.id)}
              className="sr-only"
            />
            <span className="flex items-center gap-2">
              <o.icone
                className="size-4 shrink-0 text-brand-soft"
                aria-hidden
              />
              <b className="font-medium">{t(o.titulo)}</b>
            </span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              {t(o.texto)}
            </span>
          </label>
        ))}
      </div>
    </div>
  )
}
