import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Check, Pencil } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import { useAjustes } from "@/lib/queries"
import { fmtLimite } from "./custo-formato"

type Leitura = { ok: true; valor: number } | { ok: false; erro: string }

/** Lê o que a pessoa digitou. O servidor guarda centavos, então o valor já sai arredondado. */
function lerLimite(texto: string, minimo: number, maximo: number): Leitura {
  const limpo = texto.trim().replace(",", ".")
  if (limpo === "") return { ok: false, erro: "Digite um valor em dólar." }
  const n = Number(limpo)
  if (!Number.isFinite(n))
    return { ok: false, erro: "Digite só números, por exemplo 2 ou 2,5." }
  const valor = Math.round(n * 100) / 100
  if (valor < minimo)
    return { ok: false, erro: `O mínimo é ${fmtLimite(minimo)}.` }
  if (valor > maximo)
    return { ok: false, erro: `O máximo é ${fmtLimite(maximo)}.` }
  return { ok: true, valor }
}

/**
 * Limite de gasto do dia, com a troca ali mesmo. O valor mostrado vem da própria página de custos (`orcamento`);
 * a origem e a faixa permitida vêm dos ajustes do servidor.
 */
export function LimiteDoDia({
  orcamento,
  chamaAtencao,
}: {
  orcamento: number
  chamaAtencao: boolean
}) {
  const ajustes = useAjustes()
  const cliente = useQueryClient()
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState("")
  const [tentou, setTentou] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const botao = useRef<HTMLButtonElement>(null)
  const devolverFoco = useRef(false)

  const salvar = useMutation({
    mutationFn: (valor: number) => api.salvarOrcamento(valor),
    onSuccess: async () => {
      // Espera as duas consultas atualizarem, para o número novo já estar na tela quando o campo fechar.
      await Promise.all([
        cliente.invalidateQueries({ queryKey: ["ajustes"] }),
        cliente.invalidateQueries({ queryKey: ["custos"] }),
      ])
      fechar()
      setSalvo(true)
    },
  })

  // Ao fechar o campo, o botão "Mudar limite" volta e recebe o foco de novo (quem usa teclado não se perde).
  useEffect(() => {
    if (!editando && devolverFoco.current) {
      devolverFoco.current = false
      botao.current?.focus()
    }
  }, [editando])

  // A confirmação some sozinha.
  useEffect(() => {
    if (!salvo) return
    const t = window.setTimeout(() => setSalvo(false), 6000)
    return () => window.clearTimeout(t)
  }, [salvo])

  function abrir() {
    setTexto(String(orcamento))
    setTentou(false)
    setSalvo(false)
    salvar.reset()
    setEditando(true)
  }

  function fechar() {
    devolverFoco.current = true
    setEditando(false)
  }

  const dados = ajustes.data

  if (ajustes.error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-sm text-muted-foreground">
          Não consegui abrir o ajuste do limite.
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void ajustes.refetch()}
        >
          Tentar de novo
        </Button>
      </div>
    )
  }

  if (editando && dados) {
    const leitura = lerLimite(texto, dados.minimo, dados.maximo)
    const erroDeCampo = tentou && !leitura.ok ? leitura.erro : null
    const erro = erroDeCampo ?? salvar.error?.message ?? null

    const aoEnviar = (ev: FormEvent) => {
      ev.preventDefault()
      setTentou(true)
      if (leitura.ok && !salvar.isPending) salvar.mutate(leitura.valor)
    }
    const aoTeclar = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !salvar.isPending) fechar()
    }

    return (
      // noValidate: a checagem do navegador não conhece o mínimo do servidor, então a conferência é a nossa.
      <form
        noValidate
        onSubmit={aoEnviar}
        onKeyDown={aoTeclar}
        className="space-y-2"
      >
        <label htmlFor="limite-dia" className="text-sm">
          Novo limite do dia, em dólar
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-36">
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground"
            >
              US$
            </span>
            <Input
              id="limite-dia"
              type="number"
              inputMode="decimal"
              // min em zero só alinha o passo das setinhas em 0,5, 1, 1,5. O mínimo de verdade é conferido em lerLimite.
              min={0}
              max={dados.maximo}
              step={0.5}
              value={texto}
              onChange={(ev) => {
                setTexto(ev.target.value)
                if (salvar.isError) salvar.reset()
              }}
              disabled={salvar.isPending}
              aria-invalid={erro ? true : undefined}
              aria-describedby={
                erro ? "limite-dia-dica limite-dia-erro" : "limite-dia-dica"
              }
              className="pl-10 tabular-nums"
              autoFocus
            />
          </div>
          <Button type="submit" disabled={salvar.isPending}>
            {salvar.isPending ? "Salvando…" : "Salvar"}
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={fechar}
            disabled={salvar.isPending}
          >
            Cancelar
          </Button>
        </div>
        <p id="limite-dia-dica" className="text-xs text-muted-foreground">
          De {fmtLimite(dados.minimo)} a {fmtLimite(dados.maximo)}. Vale na
          hora.
        </p>
        {erro && (
          <p
            id="limite-dia-erro"
            role="alert"
            className="text-xs text-destructive"
          >
            {erro}
          </p>
        )}
      </form>
    )
  }

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="text-sm">
          Limite do dia:{" "}
          <span className="font-medium tabular-nums">
            {fmtLimite(orcamento)}
          </span>
          {dados && (
            <span className="text-xs text-muted-foreground">
              {" "}
              (
              {dados.origem === "app"
                ? "definido por você"
                : "valor padrão do servidor"}
              )
            </span>
          )}
        </p>
        <Button
          ref={botao}
          variant={chamaAtencao ? "outline" : "ghost"}
          size="sm"
          onClick={abrir}
          disabled={!dados}
          title="Mudar o limite de gasto por dia"
        >
          <Pencil />
          Mudar limite
        </Button>
      </div>
      {salvo && (
        <p
          role="status"
          className="flex items-center gap-1.5 text-xs font-medium text-ok"
        >
          <Check className="size-3.5" />
          Limite salvo. Vale na hora.
        </p>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        O dia conta em horário universal (UTC) e vira às 21h em Brasília.
      </p>
    </div>
  )
}
