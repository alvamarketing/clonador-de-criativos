import { useRef, useState, type FormEvent } from "react"
import {
  Funnel,
  LoaderCircle,
  Megaphone,
  Search,
  TriangleAlert,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Campo } from "@/components/campo"
import { Segmentado, type OpcaoSegmentada } from "@/components/segmentado"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { fmtUsd } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { Opcao } from "@/modulos/pesquisa/components/novo-pedido-opcoes"
import { CampoPais } from "@/modulos/pesquisa/components/novo-pedido-pais"
import {
  ANUNCIOS_NA_BUSCA,
  ANUNCIOS_POR_CONCORRENTE,
  CONCORRENTES,
  situacaoDoFunil,
  tetoDoFunil,
} from "../lib/estimativa"
import {
  corpoDoFunil,
  erroDaPalavra,
  parametrosDaEstimativa,
  rascunhoInicial,
  type RascunhoDoFunil,
} from "../lib/novo"
import { useCriarFunil, useEstimativaDoFunil } from "../lib/queries"
import type { ModoDoFunil } from "../lib/types"
import { NovoFunilCusto } from "./novo-funil-custo"

const OPCOES_DE_CONCORRENTES = CONCORRENTES.map((n) => ({
  valor: String(n),
  texto: String(n),
}))
const OPCOES_DE_ANUNCIOS = ANUNCIOS_POR_CONCORRENTE.map((n) => ({
  valor: String(n),
  texto: String(n),
}))
const OPCOES_DE_ANUNCIOS_NA_BUSCA = ANUNCIOS_NA_BUSCA.map((n) => ({
  valor: String(n),
  texto: String(n),
}))

/** As duas portas de entrada. O texto vem na hora de desenhar a tela, para seguir o idioma. */
const opcoesDeModo = (): OpcaoSegmentada<ModoDoFunil>[] => [
  { valor: "anuncios", texto: t("funil.novo.modo.anuncios"), icone: Megaphone },
  { valor: "google", texto: t("funil.novo.modo.google"), icone: Search },
]

/**
 * O pedido de um funil: por onde começar (anúncios da Meta, o padrão, ou Google), a palavra, o país, quantos concorrentes e as etapas
 * opcionais, com o custo à vista no cifrão. No modo Anúncios a palavra aceita até 3, separadas por vírgula.
 * O botão só libera com a estimativa das escolhas atuais na tela e sem chave faltando nem limite do dia estourado. Com outro funil andando,
 * `funilAndando` avisa a página do formulário; o clique segue livre e a recusa do servidor (409) aparece escrita no formulário.
 */
export function NovoFunilForm({
  funilAndando,
  termoInicial = "",
}: {
  funilAndando: boolean
  /** A palavra que já vem escrita (de um funil que falhou sem anúncios: a pessoa ajusta e tenta de novo). */
  termoInicial?: string
}) {
  const [rascunho, setRascunho] = useState<RascunhoDoFunil>(() =>
    rascunhoInicial(termoInicial)
  )
  const [tentou, setTentou] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const criar = useCriarFunil()
  const mudar = (parcial: Partial<RascunhoDoFunil>) => {
    setRascunho((r) => ({ ...r, ...parcial }))
    criar.reset()
  }

  const porAnuncios = rascunho.modo === "anuncios"
  const erroDaPalavraDigitada = erroDaPalavra(rascunho.palavra, rascunho.modo)
  const erroCampo =
    erroDaPalavraDigitada === null
      ? null
      : t(`funil.novo.erro.${erroDaPalavraDigitada}`)
  const estimativa = useEstimativaDoFunil(parametrosDaEstimativa(rascunho))
  // Com a escolha mudada, o número que ainda está na tela é o da anterior: o botão espera o novo.
  const pronta = estimativa.data !== undefined && !estimativa.isPlaceholderData
  const situacao = situacaoDoFunil(
    pronta ? estimativa.data : undefined,
    rascunho
  )

  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    setTentou(true)
    if (criar.isPending) return
    if (erroCampo !== null) return campo.current?.focus()
    const corpo = corpoDoFunil(rascunho)
    if (!pronta || situacao.bloqueado || corpo === null) return
    criar.mutate(corpo)
  }

  const total = pronta ? estimativa.data?.totalUsd : undefined

  return (
    <form onSubmit={enviar} noValidate className="space-y-6">
      {/* Enquanto o funil é criado, tudo fica travado de uma vez. */}
      <fieldset disabled={criar.isPending} className="min-w-0 space-y-6">
        <legend className="sr-only">{t("funil.novo.legenda")}</legend>

        <Campo
          id="funil-modo"
          rotulo={t("funil.novo.campoModo")}
          destaque
          dica={
            porAnuncios
              ? t("funil.novo.modo.dicaAnuncios")
              : t("funil.novo.modo.dicaGoogle")
          }
        >
          <Segmentado<ModoDoFunil>
            rotulo={t("funil.novo.campoModo")}
            valor={rascunho.modo}
            opcoes={opcoesDeModo()}
            aoMudar={(modo) => mudar({ modo })}
          />
        </Campo>

        <Campo
          id="funil-palavra"
          rotulo={
            porAnuncios
              ? t("funil.novo.campoPalavras")
              : t("funil.novo.campoPalavra")
          }
          destaque
          dica={
            porAnuncios
              ? t("funil.novo.dicaPalavras")
              : t("funil.novo.dicaPalavra")
          }
          erro={tentou ? erroCampo : null}
        >
          <Input
            ref={campo}
            id="funil-palavra"
            value={rascunho.palavra}
            onChange={(e) => mudar({ palavra: e.target.value })}
            placeholder={
              porAnuncios
                ? t("funil.novo.exemploAnuncios")
                : t("funil.novo.exemplo")
            }
            maxLength={200}
            autoComplete="off"
            aria-invalid={tentou && erroCampo !== null}
            aria-describedby={
              tentou && erroCampo ? "funil-palavra-erro" : "funil-palavra-dica"
            }
          />
        </Campo>

        <div className="grid gap-6 sm:grid-cols-2">
          <CampoPais
            id="funil-pais"
            valor={rascunho.pais}
            aoMudar={(pais) => mudar({ pais })}
            dica={t("funil.novo.paisDica")}
          />
          <Campo
            id="funil-concorrentes"
            rotulo={t("funil.novo.campoConcorrentes")}
            destaque
            dica={
              porAnuncios
                ? t("funil.novo.dicaConcorrentesAnuncios")
                : t("funil.novo.dicaConcorrentes")
            }
          >
            <Segmentado
              rotulo={t("funil.novo.campoConcorrentes")}
              valor={String(rascunho.concorrentes)}
              opcoes={OPCOES_DE_CONCORRENTES}
              aoMudar={(v) => mudar({ concorrentes: Number(v) })}
            />
          </Campo>
        </div>

        {porAnuncios && (
          <Campo
            id="funil-anuncios-na-busca"
            rotulo={t("funil.novo.campoAnunciosNaBusca")}
            destaque
            dica={t("funil.novo.dicaAnunciosNaBusca")}
          >
            <Segmentado
              rotulo={t("funil.novo.campoAnunciosNaBusca")}
              valor={String(rascunho.anunciosNaBusca)}
              opcoes={OPCOES_DE_ANUNCIOS_NA_BUSCA}
              aoMudar={(v) => mudar({ anunciosNaBusca: Number(v) })}
            />
          </Campo>
        )}

        <div className="space-y-3.5">
          <p className="eyebrow">{t("funil.novo.opcoes")}</p>

          {!porAnuncios && (
            <div className="space-y-3">
              <Opcao
                marcado={rascunho.anuncios}
                aoMudar={(anuncios) => mudar({ anuncios })}
              >
                {t("funil.novo.anuncios")}
                <span className="block text-xs text-muted-foreground">
                  {t("funil.novo.anunciosDica")}
                </span>
              </Opcao>
              {rascunho.anuncios && (
                <div className="ml-6.5 space-y-1.5">
                  <p className="text-xs text-muted-foreground">
                    {t("funil.novo.anunciosQuantos")}
                  </p>
                  <Segmentado
                    rotulo={t("funil.novo.anunciosQuantos")}
                    valor={String(rascunho.anunciosPorConcorrente)}
                    opcoes={OPCOES_DE_ANUNCIOS}
                    aoMudar={(v) =>
                      mudar({ anunciosPorConcorrente: Number(v) })
                    }
                  />
                </div>
              )}
            </div>
          )}

          <Opcao
            marcado={rascunho.lerPaginas}
            aoMudar={(lerPaginas) => mudar({ lerPaginas })}
          >
            {t("funil.novo.lerPaginas")}
            <span className="block text-xs text-muted-foreground">
              {t("funil.novo.lerPaginasDica")}
            </span>
          </Opcao>
          {porAnuncios && (
            <Opcao
              marcado={rascunho.cruzarComGoogle}
              aoMudar={(cruzarComGoogle) => mudar({ cruzarComGoogle })}
            >
              {t("funil.novo.cruzarComGoogle")}
              <span className="block text-xs text-muted-foreground">
                {t("funil.novo.cruzarComGoogleDica")}
              </span>
            </Opcao>
          )}
          <Opcao
            marcado={rascunho.sintese}
            aoMudar={(sintese) => mudar({ sintese })}
          >
            {t("funil.novo.sintese")}
            <span className="block text-xs text-muted-foreground">
              {t("funil.novo.sinteseDica")}
            </span>
          </Opcao>
        </div>

        <NovoFunilCusto
          consulta={estimativa}
          opcoes={rascunho}
          avisoNoTopo={funilAndando}
        />

        {criar.isError && (
          <div role="alert">
            <Aviso tom="perigo" icone={<TriangleAlert className="size-4" />}>
              {criar.error.message}
            </Aviso>
          </div>
        )}

        <div className="space-y-2">
          <Button
            type="submit"
            size="lg"
            disabled={criar.isPending || !pronta || situacao.bloqueado}
            className="h-11 w-full gap-2 text-base sm:w-auto sm:px-6"
          >
            {criar.isPending ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              <Funnel className="size-4" aria-hidden />
            )}
            {criar.isPending
              ? t("funil.novo.enviando")
              : t("funil.novo.mapear")}
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {porAnuncios
              ? t("funil.novo.autorizaFase1")
              : total === undefined
                ? t("funil.novo.autorizaSemValor")
                : t("funil.novo.autoriza", {
                    valor: fmtUsd(total),
                    teto: fmtUsd(tetoDoFunil(total)),
                  })}
          </p>
          <p className="text-xs leading-relaxed font-medium text-foreground">
            {t("funil.novo.naoFaz")}
          </p>
        </div>
      </fieldset>
    </form>
  )
}
