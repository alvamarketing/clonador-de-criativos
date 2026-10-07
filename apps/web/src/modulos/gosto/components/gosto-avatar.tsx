import { Avatar } from "@/modulos/pesquisa/components/perfil-card"
import type { ContaGosto } from "../lib/types"

/**
 * O avatar da conta, o mesmo de Redes sociais e de Pessoas e negócios: a foto quando a conta já é acompanhada (e a Pesquisa guardou a
 * foto), senão as iniciais. A rota de foto é a de Redes sociais; sem foto ela responde erro e o avatar volta para as iniciais.
 */
export function AvatarDaConta({ conta }: { conta: Pick<ContaGosto, "nome" | "usuario" | "acompanhadoId"> }) {
  return (
    <Avatar
      nome={conta.nome ?? conta.usuario}
      fotoUrl={conta.acompanhadoId ? `/api/acompanhados/${encodeURIComponent(conta.acompanhadoId)}/foto` : null}
    />
  )
}
