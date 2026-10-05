import { useRef, useState, type FormEvent } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Campo } from "@/components/campo"
import { Input } from "@/components/ui/input"
import { ServidorFora } from "@/lib/api"
import { t } from "@/lib/i18n"
import { apiPesquisa } from "@/modulos/pesquisa/lib/api"
import { redeDe } from "@/modulos/pesquisa/lib/redes"
import type { EstimativaPedido } from "@/modulos/pesquisa/lib/types"
import { CampoQuantidade } from "./campo-quantidade"
import { NovoPedidoCusto, situacaoDoCusto } from "./novo-pedido-custo"
import { RodapeDoPedido, type EnvioDoPedido } from "./novo-pedido-envio"
import type { ComRascunho, RascunhoRedes } from "./novo-pedido-rascunhos"
import { FAIXA, quantidadeNaFaixa } from "./novo-pedido-validacao"
import { SeletorDeRede } from "./seletor-de-rede"

/** Análise de um perfil público de rede social: a rede, o perfil e quantas publicações ler. */
export function NovoPedidoRedes({
  valor,
  aoMudar,
  envio,
}: ComRascunho<RascunhoRedes> & { envio: EnvioDoPedido }) {
  const [tentou, setTentou] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const quantidadeRef = useRef<HTMLInputElement>(null)

  const faixa = FAIXA.perfil
  const quantidade = quantidadeNaFaixa(valor.quantidade, faixa.min, faixa.max)
  const rede = redeDe(valor.plataforma)
  // O perfil limpo, como o servidor lê. Nulo quando não serve.
  const perfil = rede.limpar(valor.usuario)
  const erroCampo =
    perfil !== null
      ? null
      : valor.usuario.trim() === ""
        ? t("pesquisa.novo.erro.perfilVazio")
        : t("pesquisa.novo.erro.perfilInvalido")
  const erroQuantidade =
    quantidade === null
      ? t("pesquisa.novo.quantidade.erro", { min: faixa.min, max: faixa.max })
      : null

  const estimativa = useQuery<EstimativaPedido>({
    queryKey: ["estimativa-novo", "perfil", quantidade, valor.plataforma],
    queryFn: () => apiPesquisa.estimarAnalise(quantidade!, valor.plataforma),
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

  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    setTentou(true)
    if (envio.pendente) return
    if (perfil === null) return campo.current?.focus()
    if (quantidade === null) return quantidadeRef.current?.focus()
    if (!pronta || situacao.bloqueado) return
    envio.enviar({
      fonte: "redes",
      corpo: {
        usuario: perfil,
        limite: quantidade,
        plataforma: valor.plataforma,
      },
    })
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-6">
      <div className="space-y-2">
        <p className="eyebrow">{t("pesquisa.novo.rede")}</p>
        <SeletorDeRede
          valor={valor.plataforma}
          aoMudar={(plataforma) => aoMudar({ plataforma })}
        />
      </div>

      <Campo
        id="pedido-perfil"
        rotulo={t("pesquisa.novo.perfil.rotulo", { rede: rede.nome })}
        destaque
        dica={
          rede.lePublicacoes
            ? t("pesquisa.novo.perfil.dica")
            : t("pesquisa.novo.perfil.dicaSemLeitura", { rede: rede.nome })
        }
        erro={tentou ? erroCampo : null}
      >
        <Input
          ref={campo}
          id="pedido-perfil"
          value={valor.usuario}
          onChange={(e) => aoMudar({ usuario: e.target.value })}
          placeholder={rede.exemplo}
          maxLength={200}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={tentou && erroCampo !== null}
          aria-describedby={
            tentou && erroCampo ? "pedido-perfil-erro" : "pedido-perfil-dica"
          }
        />
      </Campo>

      <CampoQuantidade
        ref={quantidadeRef}
        id="pedido-quantidade"
        rotulo={t("pesquisa.novo.quantidade.rotuloPublicacoes")}
        valor={valor.quantidade}
        aoMudar={(quantidade) => aoMudar({ quantidade })}
        min={faixa.min}
        max={faixa.max}
        atalhos={faixa.atalhos}
        erro={tentou || valor.quantidade.trim() !== "" ? erroQuantidade : null}
        dica={t("pesquisa.novo.quantidade.dicaPerfil", {
          min: faixa.min,
          max: faixa.max,
        })}
      />

      <NovoPedidoCusto
        consulta={estimativa}
        quantidadeOk={quantidade !== null}
        tipo="perfil"
        incluirVideos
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
