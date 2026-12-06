import { euros, ligado, obterPrecos, obterTotal } from "./dados.js?v=precos";
import { horario } from "./horario.js";

const estado = document.querySelector("#estado");
const data = document.querySelector("#data");
const total = document.querySelector("#total");
const tempoRestante = document.querySelector("#tempo-restante");
const unidades = ["dia", "hora", "minuto", "segundo"];
const digitos = unidades.map(unidade => document.getElementById(unidade + "s"));
const animar = matchMedia("(prefers-reduced-motion: no-preference)");

function atualizarAlgarismo(elemento, valor) {
  const anterior = elemento.lastElementChild;
  const novo = String(valor).padStart(2, "0");
  if (anterior.textContent === novo) return;

  const seguinte = document.createElement("span");
  seguinte.textContent = novo;
  if (animar.matches && !document.hidden && anterior.textContent !== "–") {
    anterior.className = "algarismo-anterior";
    seguinte.className = "algarismo-novo";
    elemento.replaceChildren(anterior, seguinte);
  } else {
    elemento.replaceChildren(seguinte);
  }
}

function atualizarRelogio() {
  const { aberta, data: proxima, parcelas } = horario();
  const titulo = aberta ? "A banca está aberta!" : "A próxima banca";
  const legenda = aberta
    ? "Tempo até ao fecho, às 17h"
    : proxima.charAt(0).toUpperCase() + proxima.slice(1) + ", às 13h (hora de Lisboa)";
  if (estado.textContent !== titulo) estado.textContent = titulo;
  if (data.textContent !== legenda) data.textContent = legenda;
  digitos.forEach((elemento, i) => atualizarAlgarismo(elemento, parcelas[i]));
  const partes = parcelas.map((valor, i) => valor + " " + unidades[i] + (valor === 1 ? "" : "s"));
  const descricao = partes.slice(0, -1).join(", ") + " e " + partes.at(-1);
  if (tempoRestante.textContent !== descricao) tempoRestante.textContent = descricao;
}

async function atualizarTotal() {
  if (!ligado) {
    total.textContent = "Por publicar";
    return;
  }
  try {
    const { centimos } = await obterTotal();
    const valor = centimos === null ? "Por publicar" : euros.format(centimos / 100);
    if (total.textContent !== valor) total.textContent = valor;
  } catch {
    total.textContent = "Temporariamente indisponível";
  }
}

atualizarRelogio();
atualizarTotal();
setInterval(atualizarRelogio, 1000);
if (ligado) {
  const etiquetasPrecos = document.querySelectorAll("[data-preco]");
  const atualizarEmenta = async () => {
    try {
      const { valores } = await obterPrecos();
      for (const etiqueta of etiquetasPrecos) {
        const preco = euros.format(valores[etiqueta.dataset.preco] / 100);
        if (etiqueta.textContent !== preco) etiqueta.textContent = preco;
      }
    } catch {
      // Mantém a ementa visível se a ligação aos preços falhar.
    }
  };
  atualizarEmenta();
  const atualizarDados = () => {
    if (document.hidden) return;
    atualizarTotal();
    atualizarEmenta();
  };
  setInterval(atualizarDados, 15000);
  document.addEventListener("visibilitychange", atualizarDados);
}

const visor = document.querySelector("#visor-imagem");
const foto = document.querySelector("#visor-foto");
const tituloFoto = document.querySelector("#visor-titulo");
let ultimaLigacao;

if (typeof visor?.showModal === "function") {
  for (const ligacao of document.querySelectorAll("[data-imagem]")) {
    ligacao.addEventListener("click", evento => {
      if (evento.defaultPrevented || evento.button !== 0 || evento.ctrlKey ||
          evento.metaKey || evento.shiftKey || evento.altKey) return;
      evento.preventDefault();
      ultimaLigacao = ligacao;
      tituloFoto.textContent = foto.alt = ligacao.dataset.imagem;
      foto.src = ligacao.href;
      visor.showModal();
    });
  }
  visor.addEventListener("click", evento => {
    if (evento.target === visor) visor.close();
  });
  visor.addEventListener("close", () => ultimaLigacao?.focus());
}

if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observador = new IntersectionObserver(entradas => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue;
      entrada.target.classList.add("revelar");
      observador.unobserve(entrada.target);
    }
  }, { threshold: 0.12 });
  document.querySelectorAll(".aparecer").forEach(elemento => observador.observe(elemento));
}
