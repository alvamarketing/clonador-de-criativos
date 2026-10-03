import { Link } from "react-router"
import { motion } from "motion/react"
import { Megaphone, Plus, SearchX, ServerOff } from "lucide-react"
import { Aviso } from "@/components/aviso"
import {
  mensagemDeErro,
  useTentarDeNovoSeForaDoAr,
} from "@/components/anuncios-util"
import { PageHeader } from "@/components/page-header"
import { PedidoCard } from "@/components/pedido-card"
import { EstadoVazio } from "@/components/pedido-estado"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { usePedidos } from "@/lib/queries"

const grade = {
  oculto: {},
  visivel: { transition: { staggerChildren: 0.07 } },
}

const NOVO_PEDIDO = "/?tipo=palavra"

export function AnunciosPage() {
  const { data, isLoading, error, refetch } = usePedidos("palavra")
  useTentarDeNovoSeForaDoAr(error, refetch)

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Pesquisar"
        titulo="Suas buscas de anúncios"
        descricao="Cada busca reúne anúncios da Meta Ad Library a partir de palavras, lê um por um e mostra o que se repete. Quem roda há mais tempo costuma ser o que vende."
        acao={
          <Button asChild className="gap-2">
            <Link to={NOVO_PEDIDO}>
              <Plus className="size-4" />
              Novo pedido
            </Link>
          </Button>
        }
      />

      {error && !data ? (
        <ListaComErro erro={error} />
      ) : isLoading || !data ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[190px] rounded-xl" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <EstadoVazio
          icone={<Megaphone className="size-5" />}
          titulo="Você ainda não fez nenhuma busca"
          texto="Escreva até 3 palavras do seu mercado e o app traz os anúncios que estão rodando agora, já lidos e com nota."
          acao={
            <Button asChild className="mt-2 gap-2">
              <Link to={NOVO_PEDIDO}>
                <Plus className="size-4" />
                Fazer o primeiro pedido
              </Link>
            </Button>
          }
        />
      ) : (
        <motion.div
          className="grid gap-4 md:grid-cols-2"
          variants={grade}
          initial="oculto"
          animate="visivel"
        >
          {data.map((p) => (
            <PedidoCard key={p.id} pedido={p} />
          ))}
        </motion.div>
      )}
    </div>
  )
}

function ListaComErro({ erro }: { erro: unknown }) {
  const { fora, texto } = mensagemDeErro(erro)
  return (
    <Aviso
      icone={
        fora ? <ServerOff className="size-4" /> : <SearchX className="size-4" />
      }
      tom={fora ? "info" : "perigo"}
    >
      <b className="font-medium text-foreground">
        {fora
          ? "O servidor está desligado."
          : "Não consegui carregar as buscas."}
      </b>{" "}
      {texto}
    </Aviso>
  )
}
