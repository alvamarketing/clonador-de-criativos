import { useCallback, useEffect, useState } from "react"
import { useSearchParams } from "react-router"
import { PageHeader } from "@/components/page-header"
import { t } from "@/lib/i18n"
import { ComoFunciona } from "@/modulos/pesquisa/components/como-funciona"
import { NovoPedidoAnuncios } from "@/modulos/pesquisa/components/novo-pedido-anuncios"
import { useEnvioDoPedido } from "@/modulos/pesquisa/components/novo-pedido-envio"
import { NovoPedidoGoogle } from "@/modulos/pesquisa/components/novo-pedido-google"
import { NovoPedidoOnde } from "@/modulos/pesquisa/components/novo-pedido-onde"
import {
  RASCUNHO_ANUNCIOS,
  RASCUNHO_REDES,
  rascunhoGoogleInicial,
  type RascunhoAnuncios,
  type RascunhoGoogle,
  type RascunhoRedes,
} from "@/modulos/pesquisa/components/novo-pedido-rascunhos"
import { NovoPedidoRedes } from "@/modulos/pesquisa/components/novo-pedido-redes"
import { PedidosRecentes } from "@/modulos/pesquisa/components/pedidos-recentes"
import {
  combinacaoDaUrl,
  escreverCombinacaoNaUrl,
  trocarAlvo,
  trocarFonte,
  urlNoFormatoAntigo,
  type Combinacao,
} from "@/modulos/pesquisa/lib/novo-pedido"

/**
 * O pedido único de pesquisa: "Onde buscar" (Anúncios, Google ou Redes sociais) e "Buscar por" (palavra, site ou perfil).
 * A escolha mora na URL (?fonte= e ?por=). Cada combinação guarda o que a pessoa digitou: trocar e voltar não apaga nada.
 */
export function NovoPedidoPage() {
  const [busca, setBusca] = useSearchParams()
  const combinacao = combinacaoDaUrl(busca)
  const { fonte, por } = combinacao

  // O formato antigo (?tipo=) vira o novo na própria barra de endereço.
  useEffect(() => {
    if (urlNoFormatoAntigo(busca))
      setBusca(escreverCombinacaoNaUrl(busca, combinacaoDaUrl(busca)), {
        replace: true,
      })
  }, [busca, setBusca])

  const envio = useEnvioDoPedido()
  const { reiniciar } = envio

  const [anuncios, setAnuncios] = useState<RascunhoAnuncios>(RASCUNHO_ANUNCIOS)
  const [google, setGoogle] = useState<RascunhoGoogle>(rascunhoGoogleInicial)
  const [redes, setRedes] = useState<RascunhoRedes>(RASCUNHO_REDES)
  // Funções estáveis: o seletor de marca (do módulo Criação) confere o valor sempre que a função muda.
  const mudarAnuncios = useCallback(
    (p: Partial<RascunhoAnuncios>) => setAnuncios((a) => ({ ...a, ...p })),
    []
  )
  const mudarGoogle = useCallback(
    (p: Partial<RascunhoGoogle>) => setGoogle((g) => ({ ...g, ...p })),
    []
  )
  const mudarRedes = useCallback(
    (p: Partial<RascunhoRedes>) => setRedes((r) => ({ ...r, ...p })),
    []
  )

  const ir = (nova: Combinacao) => {
    setBusca((antes) => escreverCombinacaoNaUrl(antes, nova), { replace: true })
    reiniciar()
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("pesquisa.menu.novoPedido")}
        titulo={t("pesquisa.novo.titulo")}
        descricao={t("pesquisa.novo.descricao")}
      />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="surface p-5 sm:p-6">
          {/* Enquanto o pedido é enviado, tudo fica travado de uma vez, inclusive as escolhas de cima. */}
          <fieldset disabled={envio.pendente} className="min-w-0 space-y-6">
            <legend className="sr-only">{t("pesquisa.novo.legenda")}</legend>

            <NovoPedidoOnde
              fonte={fonte}
              por={por}
              aoTrocarFonte={(f) => ir(trocarFonte(combinacao, f))}
              aoTrocarAlvo={(a) => ir(trocarAlvo(combinacao, a))}
            />

            {fonte === "anuncios" && (por === "palavra" || por === "site") && (
              // A chave recomeça o formulário ao trocar entre palavra e site (os erros do clique anterior não passam de um para o outro).
              <NovoPedidoAnuncios
                key={por}
                por={por}
                valor={anuncios}
                aoMudar={mudarAnuncios}
                envio={envio}
              />
            )}
            {fonte === "google" && por === "palavra" && (
              <NovoPedidoGoogle
                valor={google}
                aoMudar={mudarGoogle}
                envio={envio}
              />
            )}
            {fonte === "redes" && por === "perfil" && (
              <NovoPedidoRedes
                valor={redes}
                aoMudar={mudarRedes}
                envio={envio}
              />
            )}
          </fieldset>
        </div>

        <div className="lg:sticky lg:top-24">
          <ComoFunciona />
        </div>
      </div>

      <PedidosRecentes />
    </div>
  )
}
