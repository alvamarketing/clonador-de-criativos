import { Link, useSearchParams } from "react-router"
import {
  ArrowLeft,
  Ban,
  Hourglass,
  MousePointerClick,
  ScanSearch,
  Search,
  Sparkles,
  type LucideIcon,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { PageHeader } from "@/components/page-header"
import { t } from "@/lib/i18n"
import { NovoFunilForm } from "../components/novo-funil-form"
import { aguardandoEscolha, funilEmAndamento } from "../lib/andamento"
import { modoDaConsulta, termoDaConsulta } from "../lib/novo"
import { useFunis } from "../lib/queries"

/** `titulo` e `texto` guardam a chave do dicionário: quem desenha traduz na hora. */
const PASSOS: { titulo: string; texto: string; icone: LucideIcon }[] = [
  {
    titulo: "funil.comoFunciona.passo1.titulo",
    texto: "funil.comoFunciona.passo1.texto",
    icone: Search,
  },
  {
    titulo: "funil.comoFunciona.passo2.titulo",
    texto: "funil.comoFunciona.passo2.texto",
    icone: ScanSearch,
  },
  {
    titulo: "funil.comoFunciona.passo3.titulo",
    texto: "funil.comoFunciona.passo3.texto",
    icone: MousePointerClick,
  },
  {
    titulo: "funil.comoFunciona.passo4.titulo",
    texto: "funil.comoFunciona.passo4.texto",
    icone: Sparkles,
  },
]

const NUNCA_FAZ = [
  "funil.nunca.compra",
  "funil.nunca.formulario",
  "funil.nunca.pagamento",
  "funil.nunca.seguir",
]

function ComoFunciona() {
  return (
    <aside className="space-y-6" aria-label={t("funil.comoFunciona.titulo")}>
      <div className="surface space-y-5 p-5 sm:p-6">
        <h2 className="eyebrow">{t("funil.comoFunciona.titulo")}</h2>
        <ol className="space-y-5">
          {PASSOS.map((p, i) => (
            <li key={p.titulo} className="flex gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full border bg-accent text-brand-soft">
                <p.icone className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-medium">
                  <span className="text-muted-foreground tabular-nums">
                    {i + 1}.
                  </span>{" "}
                  {t(p.titulo)}
                </p>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t(p.texto)}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="surface space-y-3 p-5 sm:p-6">
        <h2 className="eyebrow">{t("funil.nunca.titulo")}</h2>
        <ul className="space-y-2.5">
          {NUNCA_FAZ.map((chave) => (
            <li
              key={chave}
              className="flex items-start gap-2.5 text-sm leading-relaxed text-muted-foreground"
            >
              <Ban
                className="mt-0.5 size-4 shrink-0 text-brand-soft"
                aria-hidden
              />
              {t(chave)}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  )
}

/** O pedido de um funil novo. Ao criar, abre a página do funil, onde se acompanha cada etapa. */
export function NovoFunilPage() {
  // O servidor só deixa começar um funil novo quando o do projeto terminou ou foi cancelado: a tela avisa antes, e o botão segue livre.
  const { data: funis } = useFunis()
  const andando = funilEmAndamento(funis)
  // De um funil que falhou sem anúncios, o botão Novo funil traz a palavra (ou o nome da página) já escrita e o modo em que ele foi pedido.
  const [consulta] = useSearchParams()
  const termoInicial = termoDaConsulta(consulta.get("termo"))
  const modoInicial = modoDaConsulta(consulta.get("modo")) ?? undefined
  // Funil parado na escolha também segura o novo: o aviso diz que falta a pessoa decidir, não que algo anda.
  const esperaEscolha = andando !== null && aguardandoEscolha(andando.estado)
  return (
    <div className="space-y-8">
      <Link
        to="/funil"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        {t("funil.voltar")}
      </Link>
      <PageHeader
        eyebrow={t("funil.novo.etiqueta")}
        titulo={t("funil.novo.titulo")}
        descricao={t("funil.novo.descricao")}
      />

      {andando && (
        <Aviso tom="atencao" icone={<Hourglass className="size-4" />}>
          <p className="font-medium">
            {esperaEscolha
              ? t("funil.novo.aguardandoTitulo")
              : t("funil.novo.andandoTitulo")}
          </p>
          <p>
            {esperaEscolha
              ? t("funil.novo.aguardandoTexto")
              : t("funil.novo.andandoTexto")}
          </p>
          <Link
            to={`/funil/${andando.id}`}
            className="mt-1 inline-block underline underline-offset-4"
          >
            {t("funil.card.abrir", { termo: andando.termo })}
          </Link>
        </Aviso>
      )}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="surface p-5 sm:p-6">
          <NovoFunilForm
            funilAndando={andando !== null}
            termoInicial={termoInicial}
            modoInicial={modoInicial}
          />
        </div>
        <div className="lg:sticky lg:top-24">
          <ComoFunciona />
        </div>
      </div>
    </div>
  )
}
