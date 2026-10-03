import { useEffect, useRef } from "react"
import { animate, useInView } from "motion/react"

interface Props {
  valor: number
  formatar?: (n: number) => string
  duracao?: number
  className?: string
}

const padrao = (n: number) => String(Math.round(n))

export function CountUp({
  valor,
  formatar = padrao,
  duracao = 1.1,
  className,
}: Props) {
  const ref = useRef<HTMLSpanElement>(null)
  const visivel = useInView(ref, { once: true })

  useEffect(() => {
    const el = ref.current
    if (!visivel || !el) return
    const reduzir = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches
    if (reduzir) {
      el.textContent = formatar(valor)
      return
    }
    const controle = animate(0, valor, {
      duration: duracao,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => {
        el.textContent = formatar(v)
      },
    })
    return () => controle.stop()
  }, [visivel, valor, duracao, formatar])

  return (
    <span ref={ref} className={className}>
      {formatar(0)}
    </span>
  )
}
