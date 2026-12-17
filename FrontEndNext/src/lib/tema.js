// Mode gelap: class "dark" pada <html>; pilihan pengguna disimpan di localStorage ("tema" = terang | gelap).
// Bila belum memilih, mengikuti pengaturan perangkat (diatur oleh skrip kecil di <head> pada layout agar tidak berkedip).
export const SKRIP_TEMA = `(function(){try{var t=localStorage.getItem("tema");if(t!=="gelap"&&t!=="terang")t=matchMedia("(prefers-color-scheme: dark)").matches?"gelap":"terang";if(t==="gelap")document.documentElement.classList.add("dark")}catch(e){}})()`

const WARNA = { gelap: "#0d1424", terang: "#ffffff" }

export function terapkanTema(tema) {
  document.documentElement.classList.toggle("dark", tema === "gelap")
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.removeAttribute("media")
    m.setAttribute("content", WARNA[tema])
  })
}
