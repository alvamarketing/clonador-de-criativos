import { useEffect, useRef, useState } from "react"
import { motion } from "motion/react"
import {
  AlertTriangle,
  Award,
  Check,
  CircleAlert,
  CircleQuestionMark,
  ClipboardCopy,
  Cog,
  Gift,
  Info,
  LayoutList,
  Lightbulb,
  LoaderCircle,
  MousePointerClick,
  Quote,
  Shapes,
  ShieldCheck,
  Tag,
  Timer,
  Zap,
  type LucideIcon,
} from "lucide-react"
import { Aviso } from "@/components/aviso"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { fmtData } from "@/lib/analise"
import { t } from "@/lib/i18n"
import { comCitacoes, type BuscaDetalhe, type FuncaoDoRoteiro, type ModeloDePagina, type PaginaCitada, type SecaoDoRoteiro } from "@/modulos/pesquisa/lib/google"
import { PAGINAS_MINIMAS_PARA_MODELO, contagemDaSecao, funcaoConhecida, paginasNaLeituraAntiga, rotuloDaFuncao, roteiroOrdenado, textoDoRoteiro } from "@/modulos/pesquisa/lib/google-modelo"
import { Bloco } from "./google-sintese"
import { ChipDePagina } from "./google-chip-pagina"
import { EstadoVazio } from "./pedido-estado"
import { itemLista } from "./perfil-card"

const ICONES: Record<FuncaoDoRoteiro, LucideIcon> = {
  gancho: Zap,
  problema: CircleAlert,
  solucao: Lightbulb,
  mecanismo: Cog,
  prova: Quote,
  autoridade: Award,
  oferta: Tag,
  bonus: Gift,
  garantia: ShieldCheck,
  perguntas: CircleQuestionMark,
  urgencia: Timer,
  chamada: MousePointerClick,
  outro: Shapes,
}

const grade = { oculto: {}, visivel: { transition: { staggerChildren: 0.05 } } }

function Funcao({ funcao }: { funcao: string }) {
  const Icone = ICONES[funcaoConhecida(funcao)]
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-soft">
      <Icone className="size-3.5" aria-hidden />
      {rotuloDaFuncao(funcao)}
    </span>
  )
}

/** Uma frase de página de outra pessoa. Sempre com a marca "referência, não copie" e a página de origem, que abre a folha da página. */
function Citacao({ texto, pagina, paginas, funcao, aoAbrirPagina }: { texto: string; pagina: number; paginas: PaginaCitada[]; funcao?: string; aoAbrirPagina: (posicao: number) => void }) {
  const origem = paginas.find((x) => x.indice === pagina)
  return (
    <figure className="space-y-1.5 rounded-lg border-l-2 border-brand-soft/50 bg-accent/30 py-2 pr-3 pl-3">
      {funcao && <Funcao funcao={funcao} />}
      <blockquote className="text-sm leading-relaxed break-words">&ldquo;{texto}&rdquo;</blockquote>
      <figcaption className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="text-warn">
          {t("pesquisa.google.modelo.referencia")}
        </Badge>
        {origem && <ChipDePagina posicao={origem.posicao} dominio={origem.dominio} aoAbrir={aoAbrirPagina} />}
      </figcaption>
    </figure>
  )
}

function CartaoDaSecao({ secao, indice, modelo, aoAbrirPagina }: { secao: SecaoDoRoteiro; indice: number; modelo: ModeloDePagina; aoAbrirPagina: (posicao: number) => void }) {
  const { n, total } = contagemDaSecao(secao, modelo.paginasLidas)
  const citadas = [...new Set(secao.paginas)].map((i) => modelo.paginas.find((x) => x.indice === i)).filter((p): p is PaginaCitada => p !== undefined)
  return (
    <motion.li variants={itemLista} className="surface p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className="grid size-8 shrink-0 place-items-center rounded-full border bg-accent text-sm font-semibold text-brand-soft tabular-nums" aria-hidden>
          {indice + 1}
        </span>
        <div className="min-w-0 flex-1 space-y-3">
          <div className="space-y-0.5">
            <Funcao funcao={secao.funcao} />
            <h4 className="text-base font-medium break-words">{secao.titulo}</h4>
            <p className="text-xs text-muted-foreground tabular-nums">{t("pesquisa.google.modelo.roteiro.aparece", { n, total })}</p>
          </div>
          {secao.oQueFaz && (
            <div className="space-y-0.5">
              <p className="eyebrow">{t("pesquisa.google.modelo.roteiro.oQueFaz")}</p>
              <p className="text-sm leading-relaxed">{comCitacoes(secao.oQueFaz, modelo.paginas)}</p>
            </div>
          )}
          {secao.porQue && (
            <div className="space-y-0.5">
              <p className="eyebrow">{t("pesquisa.google.modelo.roteiro.porQue")}</p>
              <p className="text-sm leading-relaxed text-muted-foreground">{comCitacoes(secao.porQue, modelo.paginas)}</p>
            </div>
          )}
          {citadas.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {citadas.map((p) => (
                <ChipDePagina key={p.indice} posicao={p.posicao} dominio={p.dominio} aoAbrir={aoAbrirPagina} />
              ))}
            </div>
          )}
          {secao.exemplos.length > 0 && (
            <div className="space-y-2">
              <p className="eyebrow">{t("pesquisa.google.modelo.roteiro.exemplos")}</p>
              <ul className="space-y-2">
                {secao.exemplos.map((x, i) => (
                  <li key={i}>
                    <Citacao texto={x.texto} pagina={x.pagina} paginas={modelo.paginas} aoAbrirPagina={aoAbrirPagina} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </motion.li>
  )
}

/**
 * Copia o roteiro em texto simples. As frases de outras páginas só entram se a pessoa marcar a caixa.
 * Se o navegador recusar a cópia, o texto aparece selecionado numa área, para copiar à mão.
 */
function CopiarRoteiro({ modelo, termo }: { modelo: ModeloDePagina; termo: string }) {
  const [incluirFrases, setIncluirFrases] = useState(false)
  const [estado, setEstado] = useState<"parado" | "copiado" | "recusado">("parado")
  const area = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (estado !== "copiado") return
    const espera = setTimeout(() => setEstado("parado"), 4000)
    return () => clearTimeout(espera)
  }, [estado])

  useEffect(() => {
    if (estado !== "recusado") return
    area.current?.focus()
    area.current?.select()
  }, [estado])

  async function copiar() {
    // A cópia sai dentro do clique: o navegador só deixa escrever na área de transferência a partir de um gesto da pessoa.
    const texto = textoDoRoteiro(modelo, { termo, incluirFrases })
    try {
      if (!navigator.clipboard) throw new Error("sem área de transferência")
      await navigator.clipboard.writeText(texto)
      setEstado("copiado")
    } catch {
      setEstado("recusado")
    }
  }

  return (
    <div className="surface space-y-3 p-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Button type="button" variant="outline" onClick={() => void copiar()} className="gap-2">
          <ClipboardCopy className="size-4" />
          {t("pesquisa.google.modelo.copiar")}
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={incluirFrases}
            onChange={(ev) => {
              setIncluirFrases(ev.target.checked)
              setEstado("parado")
            }}
            className="size-4 accent-[var(--brand)]"
          />
          {t("pesquisa.google.modelo.incluirFrases")}
        </label>
        <span role="status" className="flex items-center gap-1.5 text-sm text-ok">
          {estado === "copiado" && (
            <>
              <Check className="size-4" aria-hidden />
              {t("pesquisa.google.modelo.copiado")}
            </>
          )}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t("pesquisa.google.modelo.incluirFrasesDica")}</p>
      {estado === "recusado" && (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">
            {t("pesquisa.google.modelo.copiarFalhou")}
          </p>
          <textarea
            ref={area}
            readOnly
            rows={10}
            value={textoDoRoteiro(modelo, { termo, incluirFrases })}
            aria-label={t("pesquisa.google.modelo.copiarTexto")}
            onFocus={(ev) => ev.currentTarget.select()}
            className="w-full rounded-lg border bg-background p-3 font-mono text-xs leading-relaxed focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      )}
    </div>
  )
}

/** A aba Modelo: o roteiro de uma página nova, montado com o que as páginas lidas têm em comum. Frases de outras páginas aparecem sempre marcadas. */
export function GoogleModelo({ detalhe, aoAbrirPagina, aoIrParaPaginas }: { detalhe: BuscaDetalhe; aoAbrirPagina: (posicao: number) => void; aoIrParaPaginas: () => void }) {
  const { busca, progresso } = detalhe
  const modelo = detalhe.modelo ?? null
  const status = busca.modeloStatus
  const antigas = paginasNaLeituraAntiga(detalhe.paginas).length
  const motivo = busca.modeloErro ?? t("pesquisa.google.sintese.falhouSemMotivo")

  const cabecalho = (
    <div>
      <h2 className="text-lg font-medium">{t("pesquisa.google.modelo.titulo")}</h2>
      <p className="max-w-2xl text-sm text-muted-foreground">{t("pesquisa.google.modelo.descricao")}</p>
    </div>
  )

  if (!modelo) {
    if (status === "gerando")
      return (
        <>
          {cabecalho}
          <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>{t("pesquisa.google.modelo.gerando")}</Aviso>
        </>
      )
    const faltaLer = progresso.lidas < PAGINAS_MINIMAS_PARA_MODELO
    return (
      <>
        {cabecalho}
        {status === "falhou" && (
          <Aviso icone={<AlertTriangle className="size-4" />} tom="perigo">
            {t("pesquisa.google.modelo.falhou", { motivo })}
          </Aviso>
        )}
        <EstadoVazio
          icone={<LayoutList className="size-5" />}
          titulo={t("pesquisa.google.modelo.vazio.titulo")}
          texto={faltaLer ? t("pesquisa.google.modelo.vazio.precisa", { n: progresso.lidas }) : t("pesquisa.google.modelo.vazio.pronto")}
          acao={
            faltaLer ? (
              <Button type="button" variant="outline" className="mt-2" onClick={aoIrParaPaginas}>
                {t("pesquisa.google.painel.irParaPaginas")}
              </Button>
            ) : undefined
          }
        />
        {antigas > 0 && <Aviso icone={<Info className="size-4" />}>{t("pesquisa.google.modelo.vazio.leituraNova", { count: antigas })}</Aviso>}
      </>
    )
  }

  const secoes = roteiroOrdenado(modelo)
  const citar = (n: number) => {
    const p = modelo.paginas.find((x) => x.indice === n)
    return p ? <ChipDePagina key={n} posicao={p.posicao} dominio={p.dominio} aoAbrir={aoAbrirPagina} /> : null
  }

  return (
    <>
      {cabecalho}
      {status === "gerando" && <Aviso icone={<LoaderCircle className="size-4 animate-spin" />}>{t("pesquisa.google.modelo.gerandoDeNovo")}</Aviso>}
      {status === "falhou" && (
        <Aviso icone={<AlertTriangle className="size-4" />} tom="atencao">
          {t("pesquisa.google.modelo.falhouNova", { motivo })}
        </Aviso>
      )}
      <Aviso icone={<Info className="size-4" />}>{t("pesquisa.google.modelo.aviso")}</Aviso>
      <p className="text-xs text-muted-foreground">{t("pesquisa.google.modelo.feitoPor", { modelo: modelo.modelo, data: fmtData(modelo.geradaEm), count: modelo.paginasLidas })}</p>
      <CopiarRoteiro modelo={modelo} termo={busca.termo} />

      <section className="space-y-3">
        <div>
          <h3 className="text-base font-medium">{t("pesquisa.google.modelo.roteiro.titulo")}</h3>
          <p className="text-xs text-muted-foreground">{t("pesquisa.google.modelo.roteiro.nota")}</p>
        </div>
        {secoes.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("pesquisa.google.modelo.semRoteiro")}</p>
        ) : (
          <motion.ol role="list" className="space-y-3" variants={grade} initial="oculto" animate="visivel">
            {secoes.map((s, i) => (
              <CartaoDaSecao key={`${s.ordem}-${i}`} secao={s} indice={i} modelo={modelo} aoAbrirPagina={aoAbrirPagina} />
            ))}
          </motion.ol>
        )}
      </section>

      <div className="space-y-8 pt-3">
        <Bloco titulo={t("pesquisa.google.modelo.angulos.titulo")} nota={t("pesquisa.google.modelo.angulos.nota")} achados={modelo.angulos} citar={citar} paginas={modelo.paginas} />
        <Bloco
          titulo={t("pesquisa.google.modelo.diferenciais.titulo")}
          nota={t("pesquisa.google.modelo.diferenciais.nota")}
          selo={t("pesquisa.google.modelo.diferenciais.selo")}
          achados={modelo.diferenciais}
          citar={citar}
          paginas={modelo.paginas}
        />
        {modelo.frasesDeReferencia.length > 0 && (
          <section className="space-y-2.5">
            <div>
              <h3 className="text-base font-medium">{t("pesquisa.google.modelo.frases.titulo")}</h3>
              <p className="text-xs text-muted-foreground">{t("pesquisa.google.modelo.frases.nota")}</p>
            </div>
            <ul className="grid gap-3 md:grid-cols-2">
              {modelo.frasesDeReferencia.map((f, i) => (
                <li key={i}>
                  <Citacao texto={f.texto} pagina={f.pagina} paginas={modelo.paginas} funcao={f.funcao} aoAbrirPagina={aoAbrirPagina} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {modelo.ressalvas.length > 0 && (
          <Aviso icone={<Info className="size-4" />}>
            <p className="font-medium text-foreground">{t("pesquisa.google.modelo.ressalvas")}</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {modelo.ressalvas.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </Aviso>
        )}
      </div>
    </>
  )
}
