import { useMutation, useQueryClient } from "@tanstack/react-query"
import { LoaderCircle, Search, TriangleAlert } from "lucide-react"
import { useNavigate } from "react-router"
import { Aviso } from "@/components/aviso"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import type { NovaBusca } from "@/modulos/pesquisa/lib/google"
import {
  destinoDeAnuncios,
  destinoDeRedes,
  destinoDoGoogle,
} from "@/modulos/pesquisa/lib/novo-pedido"
import type { Rede } from "@/modulos/pesquisa/lib/redes"
import type { NovoPedido } from "@/modulos/pesquisa/lib/types"

/** O que vai ao servidor em cada combinação: um pedido de anúncios, uma busca no Google ou a análise de um perfil. */
export type PedidoParaEnviar =
  | { fonte: "anuncios"; corpo: NovoPedido }
  | { fonte: "google"; corpo: NovaBusca }
  | {
      fonte: "redes"
      corpo: { usuario: string; limite: number; plataforma: Rede }
    }

/** O que a página guarda do envio: se está indo, o erro do servidor e como pedir ou limpar. */
export interface EnvioDoPedido {
  pendente: boolean
  erro: string | null
  enviar: (pedido: PedidoParaEnviar) => void
  reiniciar: () => void
}

/**
 * Cria o pedido da combinação, atualiza a lista dele e abre a página do que foi criado.
 * Os pedidos de anúncios e a busca no Google abrem a própria página; o perfil abre o acompanhado, ou a conta.
 */
export function useEnvioDoPedido(): EnvioDoPedido {
  const navegar = useNavigate()
  const cliente = useQueryClient()
  const pedir = useMutation({
    mutationFn: async (
      p: PedidoParaEnviar
    ): Promise<{ destino: string; lista: string }> => {
      if (p.fonte === "anuncios") {
        const r = await apiPesquisa.criarPedido(p.corpo)
        return {
          destino: destinoDeAnuncios(p.corpo.tipo, r.id),
          lista: "pedidos",
        }
      }
      if (p.fonte === "google") {
        const r = await apiGoogle.criarBusca(p.corpo)
        return { destino: destinoDoGoogle(r.id), lista: "buscas-google" }
      }
      const r = await apiPesquisa.iniciarAnalise(
        p.corpo.usuario,
        p.corpo.limite,
        p.corpo.plataforma
      )
      return { destino: destinoDeRedes(r), lista: "perfis" }
    },
    onSuccess: (r) => {
      void cliente.invalidateQueries({ queryKey: [r.lista] })
      navegar(r.destino)
    },
  })
  return {
    pendente: pedir.isPending,
    erro: pedir.isError ? pedir.error.message : null,
    enviar: pedir.mutate,
    reiniciar: pedir.reset,
  }
}

/** O fim de todo formulário: o erro do servidor, o botão de pedir e a frase que diz o que o clique autoriza. */
export function RodapeDoPedido({
  envio,
  bloqueado,
  rotulo,
  autorizacao,
}: {
  envio: EnvioDoPedido
  /** O pedido ainda não pode ser enviado (sem estimativa, chave faltando, passa do limite do dia). */
  bloqueado: boolean
  rotulo: string
  autorizacao: string
}) {
  return (
    <>
      {envio.erro && (
        <div role="alert">
          <Aviso tom="perigo" icone={<TriangleAlert className="size-4" />}>
            {envio.erro}
          </Aviso>
        </div>
      )}

      <div className="space-y-2">
        <Button
          type="submit"
          size="lg"
          disabled={envio.pendente || bloqueado}
          className="h-11 w-full gap-2 text-base sm:w-auto sm:px-6"
        >
          {envio.pendente ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Search className="size-4" />
          )}
          {envio.pendente ? t("pesquisa.novo.enviando") : rotulo}
        </Button>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {autorizacao}
        </p>
      </div>
    </>
  )
}
