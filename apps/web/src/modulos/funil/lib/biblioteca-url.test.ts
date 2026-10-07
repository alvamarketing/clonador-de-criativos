import { describe, expect, it } from "vitest"
import { urlDaBibliotecaDoAnunciante } from "./anunciante"

describe("urlDaBibliotecaDoAnunciante", () => {
  it("abre os anúncios ativos da página na Biblioteca de Anúncios, em todos os países", () => {
    const url = urlDaBibliotecaDoAnunciante("456431354414582")
    expect(url).toBe(
      "https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&view_all_page_id=456431354414582&search_type=page&media_type=all"
    )
    expect(new URL(url!).hostname).toBe("www.facebook.com")
  })

  it("só aceita o identificador numérico da página", () => {
    for (const ruim of ["", "abc", "123", "1234 5678", "12345&x=1", "javascript:alert(1)", "12345678901234567890123456"])
      expect(urlDaBibliotecaDoAnunciante(ruim)).toBeNull()
  })
})
