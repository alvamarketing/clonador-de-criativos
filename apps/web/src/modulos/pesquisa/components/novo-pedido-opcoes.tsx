import type { ReactNode } from "react"
import { t } from "@/lib/i18n"
import { Trans } from "@/components/trans"

/** Uma caixa de marcar com o texto ao lado. Serve a qualquer formulário do Novo pedido. */
export function Opcao({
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
      <p className="eyebrow">{t("pesquisa.novo.opcoes")}</p>
      <Opcao marcado={incluirVideos} aoMudar={aoMudarVideos}>
        <Trans
          chave="pesquisa.novo.incluirVideos"
          componentes={{ dica: <span className="text-muted-foreground" /> }}
        />
      </Opcao>
      <Opcao marcado={apenasAtivos} aoMudar={aoMudarAtivos}>
        {t("pesquisa.novo.soNoAr")}
      </Opcao>
    </div>
  )
}
