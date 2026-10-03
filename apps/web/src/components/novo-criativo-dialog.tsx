import { useState } from "react"
import { Link, useNavigate } from "react-router"
import { ArrowLeft, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  PassoFonte,
  useFontesDeCriativo,
  type Aba,
  type Fonte,
  type Fontes,
} from "./novo-criativo-fonte"
import { destinoDaPeca, PassoPecas, type Peca } from "./novo-criativo-pecas"

/** O conteúdo só existe com o diálogo aberto, então cada abertura recomeça pelo passo 1. */
function Corpo({
  fontes,
  aoFechar,
  aoEscolherPeca,
}: {
  fontes: Fontes
  aoFechar: () => void
  aoEscolherPeca: (p: Peca) => void
}) {
  const [fonte, setFonte] = useState<Fonte | null>(null)
  const [aba, setAba] = useState<Aba | null>(null)
  const [voltou, setVoltou] = useState(false)

  return (
    <>
      <DialogHeader className="shrink-0 gap-1.5 border-b px-5 py-4 pr-14">
        <DialogTitle className="text-lg leading-tight">
          O que você quer clonar?
        </DialogTitle>
        <DialogDescription>
          {fonte
            ? "Passo 2 de 2: escolha a peça que você quer clonar."
            : "Passo 1 de 2: escolha de onde vem a referência. Só aparece o que você já analisou."}
        </DialogDescription>
      </DialogHeader>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
        {fonte ? (
          <PassoPecas
            key={`${fonte.tipo}-${fonte.id}`}
            fonte={fonte}
            aoEscolher={aoEscolherPeca}
          />
        ) : (
          <PassoFonte
            fontes={fontes}
            aba={aba}
            aoMudarAba={setAba}
            aoEscolher={(f) => {
              setVoltou(false)
              setFonte(f)
            }}
            aoFechar={aoFechar}
            focar={voltou}
          />
        )}
      </div>

      <DialogFooter className="mx-0 mb-0 shrink-0 flex-col rounded-none px-5 py-3 sm:flex-row sm:items-center sm:justify-start">
        {fonte && (
          <Button
            type="button"
            variant="outline"
            className="gap-2"
            onClick={() => {
              setVoltou(true)
              setFonte(null)
            }}
          >
            <ArrowLeft className="size-4" />
            Voltar
          </Button>
        )}
        <Button
          asChild
          variant="link"
          size="sm"
          className="text-muted-foreground sm:ml-auto"
        >
          <Link to="/" onClick={aoFechar}>
            Quero pesquisar algo novo
          </Link>
        </Button>
      </DialogFooter>

      <DialogClose asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          className="absolute top-3 right-3"
          title="Fechar"
          aria-label="Fechar"
        >
          <X />
        </Button>
      </DialogClose>
    </>
  )
}

/**
 * "Novo criativo": a pessoa escolhe, entre o que já foi analisado (anúncios ou orgânico), o que quer clonar.
 * Escolher a peça leva ao clonar, e o Voltar de lá retorna para Criativos.
 */
export function NovoCriativoDialog({
  aberto,
  aoMudar,
}: {
  aberto: boolean
  aoMudar: (aberto: boolean) => void
}) {
  const navegar = useNavigate()
  // As listas só são pedidas ao servidor com o diálogo aberto.
  const fontes = useFontesDeCriativo(aberto)

  const escolherPeca = (p: Peca) => {
    aoMudar(false)
    navegar(destinoDaPeca(p))
  }

  return (
    <Dialog open={aberto} onOpenChange={aoMudar}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-4xl"
      >
        <Corpo
          fontes={fontes}
          aoFechar={() => aoMudar(false)}
          aoEscolherPeca={escolherPeca}
        />
      </DialogContent>
    </Dialog>
  )
}
