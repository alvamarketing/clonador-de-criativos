import { Link } from "react-router"
import { motion } from "motion/react"
import {
  EyeOff,
  FileText,
  Globe,
  Megaphone,
  Search,
  Share2,
  WandSparkles,
  type LucideIcon,
} from "lucide-react"
import { t } from "@/lib/i18n"
import {
  contagensComItens,
  type TelaDaEtiqueta,
} from "@/modulos/pesquisa/lib/etiquetas"
import type { Etiqueta } from "@/modulos/pesquisa/lib/types"
import { useAlternarFavorita } from "@/modulos/pesquisa/lib/queries"
import { EtiquetaEstrela } from "./etiqueta-estrela"
import { IconeDeTipo, nomeDoTipoDeEtiqueta } from "./etiqueta-tipo"
import { Avatar, itemLista } from "./perfil-card"

/**
 * Ícone e rótulo curto de cada tela em que uma etiqueta tem itens. Os ícones são os do menu e os do Novo pedido.
 * "anuncios" são os pedidos por palavra e "concorrentes" os por site: as duas contagens do servidor, cada uma com o nome novo.
 */
const TELAS: Record<TelaDaEtiqueta, { icone: LucideIcon; rotulo: string }> = {
  organico: { icone: Share2, rotulo: "pesquisa.etiquetas.tela.organico" },
  anuncios: { icone: Megaphone, rotulo: "pesquisa.etiquetas.tela.anuncios" },
  concorrentes: {
    icone: Globe,
    rotulo: "pesquisa.etiquetas.tela.concorrentes",
  },
  buscas: { icone: Search, rotulo: "pesquisa.etiquetas.tela.buscas" },
  paginas: { icone: FileText, rotulo: "pesquisa.etiquetas.tela.paginas" },
  criativos: {
    icone: WandSparkles,
    rotulo: "pesquisa.etiquetas.tela.criativos",
  },
}

/**
 * Uma pessoa ou um negócio na lista: o nome, o tipo e quantos itens há em cada tela. O link do nome cobre o cartão;
 * a estrela fica acima dele e marca ou tira dos favoritos sem abrir a etiqueta. Quem recusa a estrela é avisado pela
 * página (`aoMudarErro`), porque o cartão troca de grupo ao ser marcado e já não está na tela quando o erro chega.
 */
export function EtiquetaCard({
  etiqueta,
  aoMudarErro,
}: {
  etiqueta: Etiqueta
  aoMudarErro?: (mensagem: string | null) => void
}) {
  const contagens = contagensComItens(etiqueta)
  const favoritar = useAlternarFavorita(etiqueta.id, (mensagem) =>
    aoMudarErro?.(
      mensagem === null
        ? null
        : t("pesquisa.etiquetas.estrela.erro", {
            nome: etiqueta.nome,
            mensagem,
          })
    )
  )
  return (
    <motion.div
      variants={itemLista}
      whileHover={{ y: -3 }}
      className="surface surface-hover relative space-y-4 p-5"
    >
      <div className="flex items-start gap-3">
        <Avatar nome={etiqueta.nome} fotoUrl={etiqueta.fotoUrl} />
        <div className="min-w-0 flex-1 space-y-1">
          <Link
            to={`/etiquetas/${etiqueta.id}`}
            title={etiqueta.nome}
            className="block rounded-md after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            <span className="block truncate font-medium">{etiqueta.nome}</span>
          </Link>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <IconeDeTipo tipo={etiqueta.tipo} className="size-3.5 text-brand-soft" />
              {nomeDoTipoDeEtiqueta(etiqueta.tipo)}
            </span>
            {etiqueta.oculta && (
              <span className="inline-flex items-center gap-1 text-xs">
                <EyeOff className="size-3" aria-hidden />
                {t("pesquisa.etiquetas.oculta")}
              </span>
            )}
          </p>
        </div>
        <EtiquetaEstrela
          nome={etiqueta.nome}
          favorita={etiqueta.favorita}
          pendente={favoritar.isPending}
          aoAlternar={() => favoritar.mutate(etiqueta)}
          className="-mt-1 -mr-1"
        />
      </div>

      <div className="border-t pt-3">
        {contagens.length > 0 ? (
          <ul
            className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground"
            aria-label={t("pesquisa.etiquetas.card.contagens")}
          >
            {contagens.map(({ tela, n }) => {
              const { icone: Icone, rotulo } = TELAS[tela]
              return (
                <li key={tela} className="inline-flex items-center gap-1.5">
                  <Icone className="size-3.5 text-brand-soft" aria-hidden />
                  <span>{t(rotulo)}</span>
                  <b className="font-semibold text-foreground tabular-nums">
                    {n}
                  </b>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t("pesquisa.etiquetas.card.semItens")}
          </p>
        )}
      </div>
    </motion.div>
  )
}
