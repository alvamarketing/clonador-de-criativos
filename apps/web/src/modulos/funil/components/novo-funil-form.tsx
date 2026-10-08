import { useRef, useState, type FormEvent } from "react"
import {
  Funnel,
  LoaderCircle,
  Megaphone,
  Search,
  TriangleAlert,
  UserRound,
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
  ANUNCIOS_DA_PAGINA,
  ANUNCIOS_NA_BUSCA,
  ANUNCIOS_POR_CONCORRENTE,
  CONCORRENTES,
  modoComFases,
  situacaoDoFunil,
  tetoDoFunil,
} from "../lib/estimativa"
import {
  corpoDoFunil,
  erroDaPalavra,
  parametrosDaEstimativa,
  rascunhoInicial,
  trocarDeModo,
  type RascunhoDoFunil,
} from "../lib/novo"
import { useCriarFunil, useEstimativaDoFunil } from "../lib/queries"
import type { ModoDoFunil } from "../lib/types"
import { NovoFunilCusto } from "./novo-funil-custo"
import { NovoFunilPessoa } from "./novo-funil-pessoa"

const numeros = (lista: readonly number[]) =>
  lista.map((n) => ({ valor: String(n), texto: String(n) }))

const OPCOES_DE_CONCORRENTES = numeros(CONCORRENTES)
const OPCOES_DE_ANUNCIOS = numeros(ANUNCIOS_POR_CONCORRENTE)
const OPCOES_DE_ANUNCIOS_NA_BUSCA = numeros(ANUNCIOS_NA_BUSCA)
const OPCOES_DE_ANUNCIOS_DA_PAGINA = numeros(ANUNCIOS_DA_PAGINA)

/** As três portas de entrada: a pessoa ou empresa (a primeira e o padrão), as palavras e o Google. O texto vem na hora de desenhar a tela, para seguir o idioma. */
const opcoesDeModo = (): OpcaoSegmentada<ModoDoFunil>[] => [
  { valor: "pessoa", texto: t("funil.novo.modo.pessoa"), icone: UserRound },
  { valor: "anuncios", texto: t("funil.novo.modo.anuncios"), icone: Megaphone },
  { valor: "google", texto: t("funil.novo.modo.google"), icone: Search },
]

/**
 * O pedido de um funil: por onde começar (a pessoa ou empresa, o padrão; os anúncios que uma palavra encontra; ou o Google), quem ou
 * qual palavra, quantos concorrentes (ou ofertas) e as etapas opcionais, com o custo à vista no cifrão. No modo Pessoa a página vem de
 * um favorito, de um link ou número colado, ou da busca pelo nome; no modo Anúncios a palavra aceita até 3, separadas por vírgula.
 * O botão só libera com a estimativa das escolhas atuais na tela, sem chave faltando nem limite do dia estourado e, no modo Pessoa, com a
 * página escolhida. Com outro funil andando, `funilAndando` avisa a página do formulário; o clique segue livre e a recusa do servidor
 * (409) aparece escrita no formulário.
 */
export function NovoFunilForm({
  funilAndando,
  termoInicial = "",
  modoInicial,
}: {
  funilAndando: boolean
  /** A palavra que já vem escrita (de um funil que falhou sem anúncios: a pessoa ajusta e tenta de novo). Só vale nos modos Anúncios e Google. */
  termoInicial?: string
  /** O modo em que o formulário abre. Sem ele vale o padrão da tela, a pessoa ou empresa. */
  modoInicial?: ModoDoFunil
}) {
  const [rascunho, setRascunho] = useState<RascunhoDoFunil>(() =>
    rascunhoInicial(termoInicial, modoInicial)
  )
  const [tentou, setTentou] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const criar = useCriarFunil()
  const mudar = (parcial: Partial<RascunhoDoFunil>) => {
    setRascunho((r) => ({ ...r, ...parcial }))
    criar.reset()
  }

  const porPessoa = rascunho.modo === "pessoa"
  const porAnuncios = rascunho.modo === "anuncios"
  const porFases = modoComFases(rascunho.modo)
  const erroDaPalavraDigitada = porPessoa
    ? null
    : erroDaPalavra(rascunho.palavra, rascunho.modo)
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
  const corpo = corpoDoFunil(rascunho)

  const enviar = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault()
    setTentou(true)
    if (criar.isPending) return
    if (erroCampo !== null) return campo.current?.focus()
    if (!pronta || situacao.bloqueado || corpo === null) return
    criar.mutate(corpo)
  }

  const total = pronta ? estimativa.data?.totalUsd : undefined
  const dicaDoModo = porPessoa
    ? t("funil.novo.modo.dicaPessoa")
    : porAnuncios
      ? t("funil.novo.modo.dicaAnuncios")
      : t("funil.novo.modo.dicaGoogle")
  const campoConcorrentes = porPessoa
    ? t("funil.novo.campoOfertas")
    : t("funil.novo.campoConcorrentes")

  return (
    <form onSubmit={enviar} noValidate className="space-y-6">
      {/* Enquanto o funil é criado, tudo fica travado de uma vez. */}
      <fieldset disabled={criar.isPending} className="min-w-0 space-y-6">
        <legend className="sr-only">{t("funil.novo.legenda")}</legend>

        <Campo
          id="funil-modo"
          rotulo={t("funil.novo.campoModo")}
          destaque
          dica={dicaDoModo}
        >
          <Segmentado<ModoDoFunil>
            rotulo={t("funil.novo.campoModo")}
            valor={rascunho.modo}
            opcoes={opcoesDeModo()}
            aoMudar={(modo) => {
              setRascunho((r) => trocarDeModo(r, modo))
              criar.reset()
            }}
          />
        </Campo>

        {porPessoa ? (
          <NovoFunilPessoa
            escolhida={rascunho.anunciante}
            aoEscolher={(anunciante) => mudar({ anunciante })}
            tentou={tentou}
          />
        ) : (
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
                tentou && erroCampo
                  ? "funil-palavra-erro"
                  : "funil-palavra-dica"
              }
            />
          </Campo>
        )}

        <div className="grid gap-6 sm:grid-cols-2">
          {/* A página de uma pessoa mostra os anúncios de todos os países: o país só entra nos modos que buscam por palavra. */}
          {!porPessoa && (
            <CampoPais
              id="funil-pais"
              valor={rascunho.pais}
              aoMudar={(pais) => mudar({ pais })}
              dica={t("funil.novo.paisDica")}
            />
          )}
          <Campo
            id="funil-concorrentes"
            rotulo={campoConcorrentes}
            destaque
            dica={
              porPessoa
                ? t("funil.novo.dicaOfertas")
                : porAnuncios
                  ? t("funil.novo.dicaConcorrentesAnuncios")
                  : t("funil.novo.dicaConcorrentes")
            }
          >
            <Segmentado
              rotulo={campoConcorrentes}
              valor={String(rascunho.concorrentes)}
              opcoes={OPCOES_DE_CONCORRENTES}
              aoMudar={(v) => mudar({ concorrentes: Number(v) })}
            />
          </Campo>
        </div>

        {porPessoa && (
          <Campo
            id="funil-anuncios-da-pagina"
            rotulo={t("funil.novo.campoAnunciosDaPagina")}
            destaque
            dica={t("funil.novo.dicaAnunciosDaPagina")}
          >
            <Segmentado
              rotulo={t("funil.novo.campoAnunciosDaPagina")}
              valor={String(rascunho.anunciosNaBusca)}
              opcoes={OPCOES_DE_ANUNCIOS_DA_PAGINA}
              aoMudar={(v) => mudar({ anunciosNaBusca: Number(v) })}
            />
          </Campo>
        )}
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

          {!porFases && (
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
          {(porAnuncios || porPessoa) && (
            <Opcao
              marcado={rascunho.cruzarComGoogle}
              aoMudar={(cruzarComGoogle) => mudar({ cruzarComGoogle })}
            >
              {porPessoa
                ? t("funil.novo.googlePessoa")
                : t("funil.novo.cruzarComGoogle")}
              <span className="block text-xs text-muted-foreground">
                {porPessoa
                  ? t("funil.novo.googlePessoaDica")
                  : t("funil.novo.cruzarComGoogleDica")}
              </span>
            </Opcao>
          )}
          <Opcao
            marcado={rascunho.sintese}
            aoMudar={(sintese) => mudar({ sintese })}
          >
            {porPessoa
              ? t("funil.novo.sinteseResumo")
              : t("funil.novo.sintese")}
            <span className="block text-xs text-muted-foreground">
              {porPessoa
                ? t("funil.novo.sinteseResumoDica")
                : t("funil.novo.sinteseDica")}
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
            disabled={
              criar.isPending ||
              !pronta ||
              situacao.bloqueado ||
              (porPessoa && corpo === null)
            }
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
            {porPessoa
              ? t("funil.novo.autorizaFase1Pessoa")
              : porAnuncios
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
