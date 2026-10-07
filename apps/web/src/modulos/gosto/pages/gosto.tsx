import { useEffect, useState } from "react"
import { ErroDeCarga } from "@/components/erro-de-carga"
import { PageHeader } from "@/components/page-header"
import { useProjetos } from "@/components/projeto-provider"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { t } from "@/lib/i18n"
import { useTentarDeNovoSeForaDoAr } from "@/modulos/pesquisa/components/anuncios-util"
import { AnaliseAba } from "../components/gosto-analise"
import { ContasAba } from "../components/gosto-contas"
import { GostoFaixa } from "../components/gosto-faixa"
import { ImportarCartao } from "../components/gosto-importar"
import { arrastoDeArquivos, erroDoArquivo } from "../lib/arquivo"
import { algoRodando } from "../lib/passos"
import { useAoTerminarDeRodar, useEstado, useImportar } from "../lib/queries"

type Aba = "contas" | "gosto"

/**
 * Meu gosto: o histórico do Instagram vira a lista de contas que a pessoa acompanha e o retrato do que ela consome.
 * Sem arquivo, o cartão de importação. Com arquivo, a faixa de ação no topo (resumo, andamento, próximo passo com o custo) e as abas Contas e Meu gosto.
 */
export function GostoPage() {
  const estado = useEstado()
  const { atual } = useProjetos()
  const importar = useImportar()
  const [erro, setErro] = useState<string | null>(null)
  const [resultadoFechado, setResultadoFechado] = useState<string | null>(null)
  const [aba, setAba] = useState<Aba>("contas")
  const [aviso, setAviso] = useState<string | null>(null)
  // O interruptor "Incluir contas sem decisão" mora aqui para sobreviver à troca de aba. Só em memória: recarregar a página volta ao padrão.
  const [incluirSemDecisao, setIncluirSemDecisao] = useState(true)
  useTentarDeNovoSeForaDoAr(estado.error, estado.refetch)
  useAoTerminarDeRodar(estado.data ? algoRodando(estado.data) : false)

  // Um arquivo solto fora da área de soltar não pode virar uma aba com o zip aberto: enquanto a página existe, o navegador não o abre.
  useEffect(() => {
    const impedir = (e: DragEvent) => {
      if (!arrastoDeArquivos(e.dataTransfer?.types)) return
      e.preventDefault()
      if (
        e.type === "dragover" &&
        e.dataTransfer &&
        !(
          e.target instanceof Element &&
          e.target.closest("[data-area-de-soltar]")
        )
      )
        e.dataTransfer.dropEffect = "none"
    }
    window.addEventListener("dragover", impedir)
    window.addEventListener("drop", impedir)
    return () => {
      window.removeEventListener("dragover", impedir)
      window.removeEventListener("drop", impedir)
    }
  }, [])

  const { mutate: enviar } = importar
  function escolher(arquivo: File, quantos = 1) {
    // O erro do próprio arquivo (não é zip, vazio, grande demais) sai aqui, sem subir nada. O do servidor chega pelo `onError`.
    const erroLocal = erroDoArquivo(arquivo)
    setErro(erroLocal)
    setAviso(quantos > 1 ? t("gosto.importar.variosArquivos") : null)
    if (erroLocal) return
    setResultadoFechado(null)
    enviar(arquivo, {
      onError: (e) => setErro(e.message),
      onSuccess: () => setAviso(null),
    })
  }

  const envio = {
    enviando: importar.isPending,
    erro,
    aoFecharErro: () => setErro(null),
    aoEscolher: escolher,
    resultado:
      importar.data && importar.data.arquivoId !== resultadoFechado
        ? importar.data
        : null,
    aoFecharResultado: () =>
      setResultadoFechado(importar.data?.arquivoId ?? null),
  }

  let corpo
  if (estado.isLoading) {
    corpo = <Skeleton className="h-64 w-full rounded-xl" />
  } else if (!estado.data) {
    corpo = estado.error ? (
      <ErroDeCarga erro={estado.error} aoTentar={() => void estado.refetch()} />
    ) : null
  } else if (!estado.data.arquivo) {
    corpo = (
      <ImportarCartao
        aoEscolher={escolher}
        enviando={envio.enviando}
        erro={erro}
        aviso={aviso}
        nomeDoProjeto={atual?.nome ?? null}
      />
    )
  } else {
    const e = estado.data
    corpo = (
      <>
        <GostoFaixa estado={e} envio={envio} />
        <Tabs
          value={aba}
          onValueChange={(v) => setAba(v as Aba)}
          className="gap-4"
        >
          <TabsList className="h-9! w-full max-sm:h-[3.125rem]! sm:w-fit">
            <TabsTrigger value="contas" className="max-sm:h-11! sm:px-5">
              {t("gosto.aba.contas")}
            </TabsTrigger>
            <TabsTrigger value="gosto" className="max-sm:h-11! sm:px-5">
              {t("gosto.aba.gosto")}
            </TabsTrigger>
          </TabsList>
          {/* A aba Contas fica montada: o filtro, a busca e a ordem sobrevivem à troca de aba. */}
          <TabsContent
            value="contas"
            forceMount
            className="data-[state=inactive]:hidden"
          >
            <ContasAba estado={e} ativa={aba === "contas"} />
          </TabsContent>
          <TabsContent value="gosto">
            <AnaliseAba
              estado={e}
              incluir={incluirSemDecisao}
              aoMudarIncluir={setIncluirSemDecisao}
            />
          </TabsContent>
        </Tabs>
      </>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={t("pesquisa.menu.grupo")}
        titulo={t("gosto.menu.item")}
        descricao={t("gosto.pagina.descricao")}
      />
      {corpo}
    </div>
  )
}
