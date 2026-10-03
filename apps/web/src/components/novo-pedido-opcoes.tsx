import type { ReactNode } from "react"
import { Link } from "react-router"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { MarcaResumo } from "@/lib/types"

/** Valor do seletor para "nenhuma marca" (o seletor não aceita valor vazio). */
export const SEM_MARCA = "sem-marca"

/** Marca opcional do pedido. Ela já vem escolhida na hora de clonar um anúncio que veio dele. */
export function SeletorDeMarca({
  marcas,
  valor,
  aoMudar,
}: {
  marcas: MarcaResumo[] | undefined
  valor: string
  aoMudar: (v: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor="pedido-marca" className="eyebrow">
        Marca (opcional)
      </label>
      <Select value={valor} onValueChange={aoMudar}>
        <SelectTrigger
          id="pedido-marca"
          className="w-full"
          aria-describedby="pedido-marca-dica"
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={SEM_MARCA}>Sem marca definida</SelectItem>
          {marcas?.map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p
        id="pedido-marca-dica"
        className="text-xs leading-relaxed text-muted-foreground"
      >
        A marca já vem escolhida quando você clonar um anúncio deste pedido.
        {marcas?.length === 0 && (
          <>
            {" "}
            Você ainda não tem marcas.{" "}
            <Link
              to="/marcas"
              className="text-foreground underline underline-offset-4"
            >
              Criar uma marca
            </Link>
            .
          </>
        )}
      </p>
    </div>
  )
}

function Opcao({
  marcado,
  aoMudar,
  children,
}: {
  marcado: boolean
  aoMudar: (v: boolean) => void
  children: ReactNode
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm">
      <input
        type="checkbox"
        checked={marcado}
        onChange={(e) => aoMudar(e.target.checked)}
        className="mt-0.5 size-4 accent-[var(--brand)]"
      />
      <span>{children}</span>
    </label>
  )
}

/** As duas opções da busca de anúncios. Perfil do Instagram não tem opções. */
export function OpcoesDeBusca({
  incluirVideos,
  apenasAtivos,
  aoMudarVideos,
  aoMudarAtivos,
}: {
  incluirVideos: boolean
  apenasAtivos: boolean
  aoMudarVideos: (v: boolean) => void
  aoMudarAtivos: (v: boolean) => void
}) {
  return (
    <div className="space-y-2.5">
      <p className="eyebrow">Opções</p>
      <Opcao marcado={incluirVideos} aoMudar={aoMudarVideos}>
        Incluir vídeos{" "}
        <span className="text-muted-foreground">
          (levam mais tempo para ler)
        </span>
      </Opcao>
      <Opcao marcado={apenasAtivos} aoMudar={aoMudarAtivos}>
        Só anúncios no ar
      </Opcao>
    </div>
  )
}
