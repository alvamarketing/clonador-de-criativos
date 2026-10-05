import { MessageCircle, ShoppingCart, Tag } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { t } from "@/lib/i18n"
import type { PaginaDaBusca } from "@/modulos/pesquisa/lib/google"
import { menorPreco, plataformaDoCheckout, temCheckout, temWhatsapp } from "@/modulos/pesquisa/lib/google-varredura"

/** O que a varredura achou na página: plataforma do primeiro checkout, WhatsApp e o menor preço. Sem achado, não ocupa espaço. */
export function SelosDaPagina({ p }: { p: PaginaDaBusca }) {
  const plataforma = plataformaDoCheckout(p)
  const preco = menorPreco(p.precos)
  const checkout = temCheckout(p)
  const whatsapp = temWhatsapp(p)
  if (!checkout && !whatsapp && !preco) return null
  return (
    <div className="flex flex-wrap gap-1.5">
      {checkout && (
        <Badge variant="outline" title={t("pesquisa.google.paginas.selo.dica.checkout")} className="gap-1 text-brand-soft">
          <ShoppingCart aria-hidden />
          {plataforma ? t("pesquisa.google.paginas.selo.checkout", { plataforma }) : t("pesquisa.google.paginas.selo.checkoutSem")}
        </Badge>
      )}
      {whatsapp && (
        <Badge variant="outline" title={t("pesquisa.google.paginas.selo.dica.whatsapp")} className="gap-1 text-ok">
          <MessageCircle aria-hidden />
          {t("pesquisa.google.paginas.selo.whatsapp")}
        </Badge>
      )}
      {preco && (
        <Badge variant="outline" title={t("pesquisa.google.paginas.selo.dica.preco")} className="gap-1 tabular-nums">
          <Tag aria-hidden />
          {preco}
        </Badge>
      )}
    </div>
  )
}
