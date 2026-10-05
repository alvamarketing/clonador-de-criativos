import { useCallback, useRef, useState, type FormEvent } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Campo } from "@/components/campo"
import { Input } from "@/components/ui/input"
import { ServidorFora } from "@/lib/api"
import { t } from "@/lib/i18n"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import type { EstimativaPedido } from "@/modulos/pesquisa/lib/types"
import { Encaixe } from "@/registro-modulos"
import { CampoQuantidade } from "./campo-quantidade"
import { NovoPedidoCusto, situacaoDoCusto } from "./novo-pedido-custo"
import { RodapeDoPedido, type EnvioDoPedido } from "./novo-pedido-envio"
import { OpcoesDeBusca } from "./novo-pedido-opcoes"
import { CampoPais } from "./novo-pedido-pais"
import type { ComRascunho, RascunhoAnuncios } from "./novo-pedido-rascunhos"
import {
  dominioDoSite,
  FAIXA,
  MAX_PALAVRAS,
  palavrasDeBusca,
  quantidadeNaFaixa,
} from "./novo-pedido-validacao"

/** Mensagem curta para quando o campo principal não serve. */
function erroDoCampo(por: "palavra" | "site", texto: string): string {
  if (por === "palavra") return t("pesquisa.novo.erro.palavra")
  return texto.trim() === ""
    ? t("pesquisa.novo.erro.siteVazio")
    : t("pesquisa.novo.erro.siteInvalido")
}

/**
 * Anúncios por palavra ou por site (Meta Ad Library), com o país da busca.
 * Os dois jeitos têm o mesmo formulário: muda o campo principal e a faixa da quantidade.
 */
export function NovoPedidoAnuncios({
  por,
  valor,
  aoMudar,
  envio,
}: ComRascunho<RascunhoAnuncios> & {
  por: "palavra" | "site"
  envio: EnvioDoPedido
}) {
  const [tentou, setTentou] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const quantidadeRef = useRef<HTMLInputElement>(null)

  const faixa = FAIXA[por]
  const textoDaQuantidade =
    por === "palavra" ? valor.quantidadePalavra : valor.quantidadeSite
  const quantidade = quantidadeNaFaixa(textoDaQuantidade, faixa.min, faixa.max)
  const listaPalavras = palavrasDeBusca(valor.palavras)
  const dominio = dominioDoSite(valor.site)
  const textoDoCampo = por === "palavra" ? valor.palavras : valor.site
  // O que de fato vai ao servidor: as 3 primeiras palavras ou o domínio limpo. Nulo quando não serve.
  const alvo =
    por === "palavra"
      ? listaPalavras.length > 0
        ? listaPalavras.slice(0, MAX_PALAVRAS).join(", ")
        : null
      : dominio
  const erroCampo = alvo === null ? erroDoCampo(por, textoDoCampo) : null
  const erroQuantidade =
    quantidade === null
      ? t("pesquisa.novo.quantidade.erro", { min: faixa.min, max: faixa.max })
      : null

  const estimativa = useQuery<EstimativaPedido>({
    queryKey: ["estimativa-novo", por, quantidade, valor.incluirVideos],
    queryFn: () =>
      apiPesquisa.estimarPedido(por, quantidade!, valor.incluirVideos),
    enabled: quantidade !== null,
    // O gasto de hoje muda a cada pedido: nada de reaproveitar número velho.
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      q.state.error instanceof ServidorFora ? 5000 : false,
  })
  const pronta =
    quantidade !== null &&
    estimativa.data !== undefined &&
    !estimativa.isPlaceholderData
  const situacao = situacaoDoCusto(pronta ? estimativa.data : undefined)

  const aoMudarMarca = useCallback(
    (marcaId: string | undefined) => aoMudar({ marcaId }),
    [aoMudar]
  )

  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    setTentou(true)
    if (envio.pendente) return
    if (alvo === null) return campo.current?.focus()
    if (quantidade === null) return quantidadeRef.current?.focus()
    if (!pronta || situacao.bloqueado) return
    envio.enviar({
      fonte: "anuncios",
      corpo: {
        tipo: por,
        termo: alvo,
        limite: quantidade,
        incluirVideos: valor.incluirVideos,
        apenasAtivos: valor.apenasAtivos,
        marcaId: valor.marcaId,
        pais: valor.pais,
      },
    })
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-6">
      {por === "palavra" ? (
        <Campo
          id="pedido-palavras"
          rotulo={t("pesquisa.novo.palavras.rotulo")}
          destaque
          dica={
            listaPalavras.length === 0
              ? t("pesquisa.novo.palavras.dica")
              : t(
                  listaPalavras.length > MAX_PALAVRAS
                    ? "pesquisa.novo.palavras.dicaExcesso"
                    : "pesquisa.novo.palavras.dicaBusca",
                  {
                    palavras: listaPalavras.slice(0, MAX_PALAVRAS).join(" · "),
                  }
                )
          }
          erro={tentou ? erroCampo : null}
        >
          <Input
            ref={campo}
            id="pedido-palavras"
            value={valor.palavras}
            onChange={(e) => aoMudar({ palavras: e.target.value })}
            placeholder={t("pesquisa.novo.palavras.exemplo")}
            maxLength={200}
            autoComplete="off"
            aria-invalid={tentou && erroCampo !== null}
            aria-describedby={
              tentou && erroCampo
                ? "pedido-palavras-erro"
                : "pedido-palavras-dica"
            }
          />
        </Campo>
      ) : (
        <Campo
          id="pedido-site"
          rotulo={t("pesquisa.comum.siteDoConcorrente")}
          destaque
          dica={
            dominio
              ? t("pesquisa.novo.site.dica", { dominio })
              : t("pesquisa.novo.site.dicaVazia")
          }
          erro={tentou ? erroCampo : null}
        >
          <Input
            ref={campo}
            id="pedido-site"
            value={valor.site}
            onChange={(e) => aoMudar({ site: e.target.value })}
            placeholder="pagina.com.br"
            inputMode="url"
            maxLength={200}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={tentou && erroCampo !== null}
            aria-describedby={
              tentou && erroCampo ? "pedido-site-erro" : "pedido-site-dica"
            }
          />
        </Campo>
      )}

      <CampoPais
        id="pedido-pais"
        valor={valor.pais}
        aoMudar={(pais) => aoMudar({ pais })}
        dica={t("pesquisa.novo.pais.dicaAnuncios")}
      />

      <Encaixe
        nome="pesquisa:novo-pedido-marca"
        props={{ valor: valor.marcaId, aoMudar: aoMudarMarca }}
      />

      <CampoQuantidade
        ref={quantidadeRef}
        id="pedido-quantidade"
        rotulo={t("pesquisa.novo.quantidade.rotuloAnuncios")}
        valor={textoDaQuantidade}
        aoMudar={(v) =>
          aoMudar(
            por === "palavra" ? { quantidadePalavra: v } : { quantidadeSite: v }
          )
        }
        min={faixa.min}
        max={faixa.max}
        atalhos={faixa.atalhos}
        erro={tentou || textoDaQuantidade.trim() !== "" ? erroQuantidade : null}
        dica={t(
          por === "site"
            ? "pesquisa.novo.quantidade.dicaSite"
            : "pesquisa.novo.quantidade.dica",
          { min: faixa.min, max: faixa.max }
        )}
      />

      <OpcoesDeBusca
        incluirVideos={valor.incluirVideos}
        apenasAtivos={valor.apenasAtivos}
        aoMudarVideos={(incluirVideos) => aoMudar({ incluirVideos })}
        aoMudarAtivos={(apenasAtivos) => aoMudar({ apenasAtivos })}
      />

      <NovoPedidoCusto
        consulta={estimativa}
        quantidadeOk={quantidade !== null}
        tipo={por}
        incluirVideos={valor.incluirVideos}
      />

      <RodapeDoPedido
        envio={envio}
        bloqueado={!pronta || situacao.bloqueado}
        rotulo={t("pesquisa.novo.pedir")}
        autorizacao={t("pesquisa.novo.autorizacao")}
      />
    </form>
  )
}
