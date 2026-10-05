import { useCallback, useRef, useState, type FormEvent } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { Info } from "lucide-react"
import { Campo } from "@/components/campo"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ServidorFora } from "@/lib/api"
import { t } from "@/lib/i18n"
import { apiGoogle } from "@/modulos/pesquisa/lib/api-google"
import { RESULTADOS, type EstimativaBusca } from "@/modulos/pesquisa/lib/google"
import { Encaixe } from "@/registro-modulos"
import { NovoPedidoCustoGoogle, situacaoDoCusto } from "./novo-pedido-custo"
import { RodapeDoPedido, type EnvioDoPedido } from "./novo-pedido-envio"
import { Opcao } from "./novo-pedido-opcoes"
import { CampoPais } from "./novo-pedido-pais"
import type { ComRascunho, RascunhoGoogle } from "./novo-pedido-rascunhos"

/** A palavra de busca precisa de ao menos 2 letras, a mesma regra do servidor. */
const MIN_LETRAS = 2

/** Busca por palavra no Google: as páginas e os anúncios pagos que aparecem. Ler as páginas é um passo à parte, depois da busca. */
export function NovoPedidoGoogle({
  valor,
  aoMudar,
  envio,
}: ComRascunho<RascunhoGoogle> & { envio: EnvioDoPedido }) {
  const [tentou, setTentou] = useState(false)
  const campo = useRef<HTMLInputElement>(null)

  const termo = valor.termo.trim()
  const erroCampo =
    termo.length < MIN_LETRAS ? t("pesquisa.google.erroPalavra") : null
  const resultados = Number(valor.resultados)

  const estimativa = useQuery<EstimativaBusca>({
    queryKey: ["estimativa-busca-google", resultados, valor.comAnuncios],
    queryFn: () => apiGoogle.estimarBusca(resultados, valor.comAnuncios),
    // O gasto de hoje muda a cada pedido: nada de reaproveitar número velho.
    staleTime: 0,
    retry: false,
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      q.state.error instanceof ServidorFora ? 5000 : false,
  })
  const pronta = estimativa.data !== undefined && !estimativa.isPlaceholderData
  const situacao = situacaoDoCusto(pronta ? estimativa.data : undefined)

  const aoMudarMarca = useCallback(
    (marcaId: string | undefined) => aoMudar({ marcaId }),
    [aoMudar]
  )

  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    setTentou(true)
    if (envio.pendente) return
    if (erroCampo !== null) return campo.current?.focus()
    if (!pronta || situacao.bloqueado) return
    envio.enviar({
      fonte: "google",
      corpo: {
        termo,
        pais: valor.pais,
        resultados,
        comAnuncios: valor.comAnuncios,
        tiraRuido: valor.pais === "br" && valor.tiraRuido,
        marcaId: valor.marcaId,
      },
    })
  }

  return (
    <form onSubmit={enviar} noValidate className="space-y-6">
      <Campo
        id="pedido-google-palavra"
        rotulo={t("pesquisa.google.campoPalavra")}
        destaque
        dica={t("pesquisa.google.dicaPalavra")}
        erro={tentou ? erroCampo : null}
      >
        <Input
          ref={campo}
          id="pedido-google-palavra"
          value={valor.termo}
          onChange={(e) => aoMudar({ termo: e.target.value })}
          placeholder={t("pesquisa.google.exemplo")}
          maxLength={200}
          autoComplete="off"
          aria-invalid={tentou && erroCampo !== null}
          aria-describedby={
            tentou && erroCampo
              ? "pedido-google-palavra-erro"
              : "pedido-google-palavra-dica"
          }
        />
      </Campo>

      <div className="grid gap-6 sm:grid-cols-2">
        <CampoPais
          id="pedido-google-pais"
          valor={valor.pais}
          aoMudar={(pais) => aoMudar({ pais })}
          dica={t("pesquisa.novo.pais.dicaGoogle")}
        />
        <Campo
          id="pedido-google-resultados"
          rotulo={t("pesquisa.google.campoResultados")}
          destaque
        >
          <Select
            value={valor.resultados}
            onValueChange={(resultados) => aoMudar({ resultados })}
          >
            <SelectTrigger id="pedido-google-resultados" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESULTADOS.map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {t("pesquisa.google.resultados", { count: n })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Campo>
      </div>

      <div className="space-y-3">
        <Opcao
          marcado={valor.comAnuncios}
          aoMudar={(comAnuncios) => aoMudar({ comAnuncios })}
        >
          {t("pesquisa.google.incluirAnuncios")}
          <span className="block text-xs text-muted-foreground">
            {t("pesquisa.google.incluirAnunciosDica")}
          </span>
        </Opcao>
        {valor.pais === "br" && (
          <Opcao
            marcado={valor.tiraRuido}
            aoMudar={(tiraRuido) => aoMudar({ tiraRuido })}
          >
            {t("pesquisa.google.tiraRuido.campo")}
            <span className="block text-xs text-muted-foreground">
              {t("pesquisa.google.tiraRuido.dica")}
            </span>
          </Opcao>
        )}
      </div>

      <Encaixe
        nome="pesquisa:novo-pedido-marca"
        props={{ valor: valor.marcaId, aoMudar: aoMudarMarca }}
      />

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0 text-brand-soft" />
        {t("pesquisa.google.nota")}
      </p>

      <NovoPedidoCustoGoogle consulta={estimativa} />

      <RodapeDoPedido
        envio={envio}
        bloqueado={!pronta || situacao.bloqueado}
        rotulo={t("pesquisa.google.buscar")}
        autorizacao={t("pesquisa.google.autoriza")}
      />
    </form>
  )
}
