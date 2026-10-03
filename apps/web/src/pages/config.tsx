import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { motion } from "motion/react"
import { useSearchParams } from "react-router"
import {
  Check,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  Palette,
  ServerOff,
  ShieldCheck,
  Tag,
  Trash2,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { PageHeader } from "@/components/page-header"
import { Trans } from "@/components/trans"
import { moedaUsd } from "@/lib/analise"
import { api, ServidorFora } from "@/lib/api"
import { PROVEDORES_ESCONDIDOS } from "@/lib/escondidos"
import { localeAtual, t } from "@/lib/i18n"
import type { Provedor, StatusChave } from "@/lib/types"
import { AbaAparencia } from "./config-aparencia"
import { AbaMarca } from "./config-marca"

interface Sobre {
  para: string
  custo: string
  onde?: { texto: string; url: string }
}

/** O que cada serviço faz e quanto custa. Função, e não tabela no topo do arquivo, para o texto sair no idioma de agora. */
function sobre(provedor: Provedor): Sobre {
  switch (provedor) {
    case "openrouter":
      return {
        para: t("nucleo.config.chaves.openrouterPara"),
        custo: t("nucleo.config.chaves.openrouterCusto", {
          leitura: moedaUsd(0.01, 2),
          de: moedaUsd(0.03, 2),
          ate: moedaUsd(0.14, 2),
        }),
        onde: {
          texto: t("nucleo.config.chaves.openrouterOnde"),
          url: "https://openrouter.ai/keys",
        },
      }
    case "jev":
      return {
        para: t("nucleo.config.chaves.jevPara"),
        custo: t("nucleo.config.chaves.jevCusto"),
      }
    case "apify":
      return {
        para: t("nucleo.config.chaves.apifyPara"),
        custo: t("nucleo.config.chaves.apifyCusto", {
          valor: moedaUsd(0.0027, 4),
          gratis: moedaUsd(5, 0),
        }),
        onde: {
          texto: t("nucleo.config.chaves.apifyOnde"),
          url: "https://console.apify.com/settings/integrations",
        },
      }
    case "izi":
      return {
        para: t("nucleo.config.chaves.iziPara"),
        custo: t("nucleo.config.chaves.iziCusto"),
        onde: {
          texto: t("nucleo.config.chaves.iziOnde"),
          url: "https://easyapp.com.br",
        },
      }
  }
}

function Estado({ chave }: { chave: StatusChave }) {
  if (!chave.configurada)
    return <Badge variant="outline">{t("nucleo.config.chaves.naoConfigurada")}</Badge>
  return (
    <Badge variant="outline" className="gap-1 text-ok">
      <Check />
      {t("nucleo.config.chaves.configurada")}
    </Badge>
  )
}

function CartaoChave({ chave }: { chave: StatusChave }) {
  const cliente = useQueryClient()
  const [valor, setValor] = useState("")
  const ehIzi = chave.provedor === "izi"
  const saldo = useQuery({
    queryKey: ["izi-saldo"],
    queryFn: () => api.saldoIzi(),
    enabled: ehIzi && chave.configurada,
    retry: false,
  })
  const [mensagem, setMensagem] = useState<{
    tipo: "ok" | "erro"
    texto: string
  } | null>(null)
  const textos = sobre(chave.provedor)

  const salvar = useMutation({
    mutationFn: (v: string) => api.salvarChave(chave.provedor, v),
    onSuccess: (r) => {
      // O campo é esvaziado na hora: a chave não fica na tela nem na memória da página.
      setValor("")
      void cliente.invalidateQueries({ queryKey: ["izi-saldo"] })
      setMensagem({
        tipo: "ok",
        texto:
          r.classificacoesNaFila > 0
            ? t("nucleo.config.chaves.salvaComFila", {
                count: r.classificacoesNaFila,
              })
            : t("nucleo.config.chaves.salva"),
      })
      void cliente.invalidateQueries({ queryKey: ["chaves"] })
    },
    onError: (e) => setMensagem({ tipo: "erro", texto: e.message }),
  })

  const remover = useMutation({
    mutationFn: () => api.removerChave(chave.provedor),
    onSuccess: () => {
      setMensagem({ tipo: "ok", texto: t("nucleo.config.chaves.removida") })
      void cliente.invalidateQueries({ queryKey: ["chaves"] })
    },
    onError: (e) => setMensagem({ tipo: "erro", texto: e.message }),
  })

  const ocupado = salvar.isPending || remover.isPending

  return (
    <motion.form
      className="surface space-y-4 p-5"
      variants={{
        oculto: { opacity: 0, y: 12 },
        visivel: { opacity: 1, y: 0 },
      }}
      onSubmit={(e) => {
        e.preventDefault()
        setMensagem(null)
        if (valor.trim().length >= 8) salvar.mutate(valor.trim())
      }}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 text-brand-soft" />
            <h2 className="text-lg font-medium">{chave.nome}</h2>
          </div>
          <p className="max-w-xl text-sm text-muted-foreground">{textos.para}</p>
        </div>
        <Estado chave={chave} />
      </div>

      <p className="text-xs text-muted-foreground">
        {textos.custo}
        {textos.onde && (
          <>
            {" "}
            <a
              href={textos.onde.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-brand-soft underline-offset-4 hover:underline"
            >
              {textos.onde.texto}
              <ExternalLink className="size-3" />
            </a>
          </>
        )}
      </p>

      <div className="flex flex-wrap gap-2">
        <Input
          type="password"
          name={`chave-${chave.provedor}`}
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder={
            chave.configurada
              ? t("nucleo.config.chaves.colarNova")
              : t("nucleo.config.chaves.colarAqui")
          }
          autoComplete="off"
          spellCheck={false}
          data-1p-ignore
          disabled={ocupado}
          className="min-w-[240px] flex-1"
          aria-label={t("nucleo.config.chaves.rotuloCampo", { nome: chave.nome })}
        />
        <Button
          type="submit"
          disabled={ocupado || valor.trim().length < 8}
          className="gap-2"
        >
          {salvar.isPending && <LoaderCircle className="size-4 animate-spin" />}
          {salvar.isPending
            ? t("nucleo.config.chaves.conferindo")
            : t("nucleo.comum.salvar")}
        </Button>
        {chave.fonte === "app" && (
          <Button
            type="button"
            variant="outline"
            disabled={ocupado}
            onClick={() => remover.mutate()}
            className="gap-2"
          >
            <Trash2 className="size-4" />
            {t("nucleo.config.chaves.remover")}
          </Button>
        )}
      </div>

      {ehIzi && chave.configurada && saldo.data && (
        <p className="text-xs text-muted-foreground">
          {[
            t("nucleo.config.chaves.saldo", {
              valor: saldo.data.disponivel ?? "?",
            }),
            saldo.data.limiteDia != null &&
              t("nucleo.config.chaves.saldoLimiteDia", {
                valor: saldo.data.limiteDia,
              }),
            saldo.data.limitePorExecucao != null &&
              t("nucleo.config.chaves.saldoPorExecucao", {
                valor: saldo.data.limitePorExecucao,
              }),
          ]
            .filter(Boolean)
            .join(" · ")}
          .
        </p>
      )}
      {chave.fonte === "ambiente" && (
        <p className="text-xs text-muted-foreground">
          {t("nucleo.config.chaves.doAmbiente")}
        </p>
      )}
      {chave.fonte === "app" && chave.atualizadoEm && (
        <p className="text-xs text-muted-foreground">
          {t("nucleo.config.chaves.guardadaEm", {
            data: new Date(chave.atualizadoEm).toLocaleString(localeAtual(), {
              day: "2-digit",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            }),
          })}
        </p>
      )}
      {mensagem && (
        <p
          role="status"
          className={
            mensagem.tipo === "ok"
              ? "text-sm text-ok"
              : "text-sm text-destructive"
          }
        >
          {mensagem.texto}
        </p>
      )}
    </motion.form>
  )
}

function AbaChaves() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["chaves"],
    queryFn: () => api.listarChaves(),
    retry: false,
  })

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-lg font-medium">{t("nucleo.config.chaves.titulo")}</h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          {t("nucleo.config.chaves.descricao")}
        </p>
      </div>

      {error ? (
        <div className="flex items-start gap-3 rounded-xl border bg-accent/40 p-4 text-sm leading-relaxed text-muted-foreground">
          <ServerOff className="mt-0.5 size-4 shrink-0 text-brand-soft" />
          <div>
            {error instanceof ServidorFora ? (
              <Trans
                chave="nucleo.config.chaves.servidorDesligado"
                params={{ comando: "pnpm dev:all" }}
                componentes={{
                  codigo: (
                    <code className="rounded bg-background/60 px-1.5 py-0.5 text-foreground" />
                  ),
                }}
              />
            ) : (
              error.message
            )}
          </div>
        </div>
      ) : isLoading || !data ? (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 rounded-xl" />
          ))}
        </div>
      ) : (
        <motion.div
          className="space-y-4"
          initial="oculto"
          animate="visivel"
          variants={{
            oculto: {},
            visivel: { transition: { staggerChildren: 0.08 } },
          }}
        >
          {data
            .filter((c) => !PROVEDORES_ESCONDIDOS.includes(c.provedor))
            .map((c) => (
              <CartaoChave key={c.provedor} chave={c} />
            ))}
        </motion.div>
      )}

      <div className="flex items-start gap-3 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-soft" />
        <p>
          <Trans
            chave="nucleo.config.chaves.rodape"
            params={{ arquivo: "storage/.chave-mestra" }}
            componentes={{
              codigo: <code className="rounded bg-background/60 px-1 py-0.5" />,
            }}
          />
        </p>
      </div>
    </div>
  )
}

const ABAS = ["chaves", "aparencia", "marca"] as const
type Aba = (typeof ABAS)[number]

export function Configuracoes() {
  const [busca, setBusca] = useSearchParams()
  const pedida = busca.get("aba")
  const aba: Aba = ABAS.includes(pedida as Aba) ? (pedida as Aba) : "chaves"

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={t("nucleo.menu.configuracoes")}
        titulo={t("nucleo.config.pagina.titulo")}
        descricao={t("nucleo.config.pagina.descricao")}
      />
      <Tabs value={aba} onValueChange={(v) => setBusca({ aba: v }, { replace: true })} className="gap-6">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="chaves" className="gap-1.5">
            <KeyRound />
            {t("nucleo.config.abas.chaves")}
          </TabsTrigger>
          <TabsTrigger value="aparencia" className="gap-1.5">
            <Palette />
            {t("nucleo.config.abas.aparencia")}
          </TabsTrigger>
          <TabsTrigger value="marca" className="gap-1.5">
            <Tag />
            {t("nucleo.config.abas.marca")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="chaves">
          <AbaChaves />
        </TabsContent>
        <TabsContent value="aparencia">
          <AbaAparencia />
        </TabsContent>
        <TabsContent value="marca">
          <AbaMarca />
        </TabsContent>
      </Tabs>
    </div>
  )
}
