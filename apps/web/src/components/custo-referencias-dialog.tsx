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
          Quanto cada etapa custa
        </Button>
      </DialogTrigger>
      <DialogContent showCloseButton={false} className="sm:max-w-3xl">
        <DialogHeader className="pr-9">
          <DialogTitle>Quanto cada etapa custa</DialogTitle>
          <DialogDescription>
            O preço de cada passo, para você saber antes de pedir.
          </DialogDescription>
        </DialogHeader>
        {/* O botão de fechar do componente base vem em inglês, então este é o nosso. */}
        <DialogClose asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            className="absolute top-2 right-2"
            title="Fechar"
            aria-label="Fechar"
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
