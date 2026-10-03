import { CircleDollarSign, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { t } from "@/lib/i18n"
import { CustoReferencias } from "./custo-referencias"

/** Botão discreto que abre a janelinha com o preço de cada etapa. */
export function CustoReferenciasDialog({
  orcamentoUsdDia,
}: {
  orcamentoUsdDia: number
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="link"
          size="sm"
          className="gap-1.5 px-0 text-muted-foreground hover:text-foreground"
        >
          <CircleDollarSign />
          {t("nucleo.custo.ref.titulo")}
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="sm:max-w-3xl">
        <DialogHeader className="pr-9">
          <DialogTitle>{t("nucleo.custo.ref.titulo")}</DialogTitle>
          <DialogDescription>
            {t("nucleo.custo.ref.descricao")}
          </DialogDescription>
        </DialogHeader>
        {/* O botão de fechar do componente base vem em inglês, então este é o nosso. */}
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute top-2 right-2"
            title={t("nucleo.comum.fechar")}
            aria-label={t("nucleo.comum.fechar")}
          >
            <X />
          </Button>
        </DialogClose>
        <div className="-mr-2 max-h-[60dvh] overflow-y-auto pr-2">
          <CustoReferencias orcamentoUsdDia={orcamentoUsdDia} />
        </div>
      </DialogContent>
    </Dialog>
  )
}
