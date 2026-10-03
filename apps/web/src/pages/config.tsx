import { useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { motion } from "motion/react"
import {
  Check,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  ServerOff,
  ShieldCheck,
  Trash2,
} from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { PageHeader } from "@/components/page-header"
import { api, ServidorFora } from "@/lib/api"
import { PROVEDORES_ESCONDIDOS } from "@/lib/escondidos"
import type { Provedor, StatusChave } from "@/lib/types"

const SOBRE: Record<
  Provedor,
  { para: string; custo: string; onde?: { texto: string; url: string } }
> = {
  openrouter: {
    para: "Lê os vídeos e as imagens, escreve os textos do clone e gera as imagens novas. Uma chave só para tudo isso.",
    custo:
      "Cerca de US$ 0,01 por Reel de 30 segundos na leitura e de US$ 0,03 a US$ 0,14 por imagem gerada. Você põe saldo na sua conta do OpenRouter.",
    onde: {
      texto: "Criar chave no OpenRouter",
      url: "https://openrouter.ai/keys",
    },
  },
  jev: {
    para: "Classifica cada publicação (abertura, tema, chamada final) e dá o papel de cada trecho do roteiro.",
    custo: "Uma fração de centavo por publicação.",
  },
  apify: {
    para: "Coleta as publicações de um perfil, com curtidas, comentários e alcance.",
    custo:
      "Cerca de US$ 0,0027 por publicação. O plano gratuito traz US$ 5 por mês.",
    onde: {
      texto: "Criar token no Apify",
      url: "https://console.apify.com/settings/integrations",
    },
  },
  izi: {
    para: "Opcional. Gera as imagens do clone com os créditos que você já tem no Easy App, no lugar do OpenRouter.",
    custo:
      "Cerca de 5 créditos por imagem no nível Rápido e 14 no Pro. Crie a chave em Conta, Conectar agentes, com permissão de gerar e limites folgados, e cole só ela aqui.",
    onde: { texto: "Abrir o Easy App", url: "https://easyapp.com.br" },
  },
}

function Estado({ chave }: { chave: StatusChave }) {
  if (!chave.configurada)
    return <Badge variant="outline">Não configurada</Badge>
  return (
    <Badge variant="outline" className="gap-1 text-ok">
      <Check />
      Configurada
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
  const sobre = SOBRE[chave.provedor]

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
            ? `Chave salva. Ela não aparece mais por aqui. ${r.classificacoesNaFila} publicação(ões) já lida(s) entraram na fila para classificar.`
            : "Chave salva. Ela não aparece mais por aqui.",
      })
      void cliente.invalidateQueries({ queryKey: ["chaves"] })
    },
    onError: (e) => setMensagem({ tipo: "erro", texto: e.message }),
  })

  const remover = useMutation({
    mutationFn: () => api.removerChave(chave.provedor),
    onSuccess: () => {
      setMensagem({ tipo: "ok", texto: "Chave removida." })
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
          <p className="max-w-xl text-sm text-muted-foreground">{sobre.para}</p>
        </div>
        <Estado chave={chave} />
      </div>

      <p className="text-xs text-muted-foreground">
        {sobre.custo}
        {sobre.onde && (
          <>
            {" "}
            <a
              href={sobre.onde.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-brand-soft underline-offset-4 hover:underline"
            >
              {sobre.onde.texto}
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
              ? "Cole uma nova chave para trocar"
              : "Cole a chave aqui"
          }
          autoComplete="off"
          spellCheck={false}
          data-1p-ignore
          disabled={ocupado}
          className="min-w-[240px] flex-1"
          aria-label={`Chave do ${chave.nome}`}
        />
        <Button
          type="submit"
          disabled={ocupado || valor.trim().length < 8}
          className="gap-2"
        >
          {salvar.isPending && <LoaderCircle className="size-4 animate-spin" />}
          {salvar.isPending ? "Conferindo" : "Salvar"}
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
            Remover
          </Button>
        )}
      </div>

      {ehIzi && chave.configurada && saldo.data && (
        <p className="text-xs text-muted-foreground">
          Saldo disponível: {saldo.data.disponivel ?? "?"} créditos
          {saldo.data.limiteDia != null &&
            ` · limite do dia da chave: ${saldo.data.limiteDia}`}
          {saldo.data.limitePorExecucao != null &&
            ` · por execução: ${saldo.data.limitePorExecucao}`}
          .
        </p>
      )}
      {chave.fonte === "ambiente" && (
        <p className="text-xs text-muted-foreground">
          Esta chave vem do ambiente do servidor. Se você colar uma aqui, a do
          app passa a valer no lugar dela.
        </p>
      )}
      {chave.fonte === "app" && chave.atualizadoEm && (
        <p className="text-xs text-muted-foreground">
          Guardada pelo app em{" "}
          {new Date(chave.atualizadoEm).toLocaleString("pt-BR", {
            day: "2-digit",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
          })}
          .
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

export function Configuracoes() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["chaves"],
    queryFn: () => api.listarChaves(),
    retry: false,
  })

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Configurações"
        titulo="Suas chaves"
        descricao="Cole cada chave uma vez. O app confere se ela funciona, guarda cifrada no seu servidor e nunca mais mostra o valor."
      />

      {error ? (
        <div className="flex items-start gap-3 rounded-xl border bg-accent/40 p-4 text-sm leading-relaxed text-muted-foreground">
          <ServerOff className="mt-0.5 size-4 shrink-0 text-brand-soft" />
          <div>
            {error instanceof ServidorFora ? (
              <>
                O servidor está desligado. Rode{" "}
                <code className="rounded bg-background/60 px-1.5 py-0.5 text-foreground">
                  pnpm dev:all
                </code>{" "}
                na pasta do projeto e recarregue esta página.
              </>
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
          As chaves ficam cifradas no banco do seu servidor. A chave que as
          protege mora em{" "}
          <code className="rounded bg-background/60 px-1 py-0.5">
            storage/.chave-mestra
          </code>
          , legível só por você. Faça backup desse arquivo junto com o banco:
          sem ele, as chaves salvas precisam ser coladas de novo.
        </p>
      </div>
    </div>
  )
}
