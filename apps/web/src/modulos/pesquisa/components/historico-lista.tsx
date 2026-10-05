import { Link } from "react-router"
import { Plus, SearchX, ServerOff } from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import {
  enderecoDoNovoPedido,
  type Fonte,
} from "@/modulos/pesquisa/lib/novo-pedido"
import { mensagemDeErro } from "./anuncios-util"

/** Os cartões de um histórico entram um depois do outro. */
export const GRADE_DA_LISTA = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

/**
 * O botão que leva ao Novo pedido já na fonte da tela. Cada histórico (Anúncios, Google, Redes sociais) só lista o que já foi
 * pedido: pedir de novo é sempre por aqui. No estado vazio, o mesmo botão ganha um texto que convida ao primeiro pedido.
 */
export function BotaoNovoPedido({
  fonte,
  rotulo = t("pesquisa.menu.novoPedido"),
  className,
}: {
  fonte: Fonte
  rotulo?: string
  className?: string
}) {
  return (
    <Button asChild className={cn("gap-2", className)}>
      <Link to={enderecoDoNovoPedido(fonte)}>
        <Plus className="size-4" />
        {rotulo}
      </Link>
    </Button>
  )
}

/** A lista não carregou: servidor desligado (a página tenta de novo sozinha) ou outro erro, com o motivo. */
export function ErroDaLista({
  erro,
  titulo,
}: {
  erro: unknown
  titulo: string
}) {
  const { fora, texto } = mensagemDeErro(erro)
  return (
    <Aviso
      icone={
        fora ? <ServerOff className="size-4" /> : <SearchX className="size-4" />
      }
      tom={fora ? "info" : "perigo"}
    >
      <b className="font-medium text-foreground">
        {fora ? t("pesquisa.comum.servidorDesligado") : titulo}
      </b>{" "}
      {texto}
    </Aviso>
  )
}
