import { euros, lerCentimos, obterPrecos, precosOriginais, produtos, publicarPrecos } from "../dados.js?v=precos";

const elemento = id => document.getElementById(id);
const caixa = elemento("caixa");
const lista = elemento("itens-caixa");
const modelo = elemento("modelo-item");
const totalConta = elemento("conta-total");
const limpar = elemento("limpar-conta");
const registar = elemento("registar-conta");
const avisoConta = elemento("aviso-conta");
const editor = elemento("editar-precos");
const formulario = elemento("formulario-precos");
const campos = elemento("campos-precos");
const listaPrecos = elemento("itens-precos");
const aviso = elemento("aviso-precos");
const recarregar = elemento("recarregar-precos");
const limiteQuantidade = 99;
const linhas = new Map();
let sessao;
let estadoPrecos;
let precos = precosOriginais;
let guardarVenda;
let aRegistar = false;

function mostrarAviso(mensagem = "", repetir = false) {
  aviso.textContent = mensagem;
  aviso.hidden = !mensagem;
  recarregar.hidden = !repetir;
}

function mostrarAvisoConta(mensagem = "") {
  avisoConta.textContent = mensagem;
  avisoConta.hidden = !mensagem;
}

function limparConta() {
  for (const linha of linhas.values()) linha.quantidade = 0;
}

function atualizarConta() {
  let total = 0;
  let temProdutos = false;
  for (const [id, linha] of linhas) {
    total += linha.quantidade * precos[id];
    temProdutos ||= linha.quantidade > 0;
    linha.preco.textContent = euros.format(precos[id] / 100);
    linha.contador.textContent = linha.quantidade;
    linha.retirar.setAttribute("aria-disabled", String(aRegistar || linha.quantidade === 0));
    linha.adicionar.setAttribute("aria-disabled", String(aRegistar || linha.quantidade === limiteQuantidade));
  }
  const montante = euros.format(total / 100);
  if (totalConta.value !== montante) totalConta.value = montante;
  limpar.disabled = aRegistar || !temProdutos;
  if (registar) registar.disabled = aRegistar || campos.disabled || total === 0;
  return total;
}

function criarLinhas() {
  for (const { id, nome } of produtos) {
    const item = modelo.content.firstElementChild.cloneNode(true);
    const retirar = item.querySelector('[data-passo="-1"]');
    const adicionar = item.querySelector('[data-passo="1"]');
    item.querySelector("[data-nome]").textContent = nome;
    item.querySelector(".quantidade").setAttribute("aria-label", "Quantidade de " + nome);
    retirar.setAttribute("aria-label", "Retirar uma unidade de " + nome);
    adicionar.setAttribute("aria-label", "Adicionar uma unidade de " + nome);
    const preco = item.querySelector("[data-unitario]");
    const contador = item.querySelector("[data-quantidade]");
    lista.append(item);

    const campo = document.createElement("div");
    campo.className = "campo-preco";
    const rotulo = document.createElement("label");
    const entrada = document.createElement("input");
    entrada.id = "preco-" + id;
    entrada.type = "text";
    entrada.inputMode = "decimal";
    entrada.maxLength = 10;
    entrada.required = true;
    rotulo.htmlFor = entrada.id;
    rotulo.textContent = nome;
    campo.append(rotulo, entrada);
    listaPrecos.append(campo);

    const linha = { quantidade: 0, preco, contador, retirar, adicionar, entrada };
    linhas.set(id, linha);
    retirar.addEventListener("click", () => {
      if (aRegistar || linha.quantidade === 0) return;
      if (registar) mostrarAvisoConta();
      linha.quantidade--;
      atualizarConta();
    });
    adicionar.addEventListener("click", () => {
      if (aRegistar || linha.quantidade === limiteQuantidade) return;
      if (registar) mostrarAvisoConta();
      linha.quantidade++;
      atualizarConta();
    });
    entrada.addEventListener("input", () => entrada.removeAttribute("aria-invalid"));
  }
}

function atualizarPrecos(registo) {
  estadoPrecos = registo;
  precos = registo?.valores ?? precosOriginais;
  for (const [id, { entrada }] of linhas) {
    entrada.value = (precos[id] / 100).toFixed(2).replace(".", ",");
    entrada.removeAttribute("aria-invalid");
  }
  atualizarConta();
}

async function carregarPrecos(mensagem = "") {
  const token = sessao;
  campos.disabled = true;
  atualizarConta();
  mostrarAviso("A carregar preços…");
  try {
    const registo = await obterPrecos();
    if (sessao !== token) return;
    campos.disabled = false;
    atualizarPrecos(registo);
    mostrarAviso(mensagem);
  } catch {
    if (sessao !== token) return;
    mostrarAviso("Os preços publicados estão indisponíveis. Tenta novamente para poderes editá-los.", true);
  }
}

export function abrirCaixa(token, publicarVenda) {
  if (!caixa) return;
  sessao = token;
  guardarVenda = publicarVenda;
  caixa.hidden = false;
  if (registar) mostrarAvisoConta();
  atualizarPrecos(null);
  carregarPrecos();
}

export function fecharCaixa(manterConta = false) {
  if (!caixa) return;
  sessao = null;
  caixa.hidden = true;
  editor.open = false;
  if (!manterConta) limparConta();
}

if (caixa) {
  criarLinhas();
  limpar.addEventListener("click", () => {
    if (aRegistar) return;
    limparConta();
    if (registar) mostrarAvisoConta();
    atualizarConta();
    linhas.values().next().value.adicionar.focus();
    if (!editor.open && !campos.disabled) carregarPrecos();
  });
  registar?.addEventListener("click", async () => {
    const centimos = atualizarConta();
    if (!sessao || !guardarVenda || registar.disabled) return;
    const token = sessao;
    aRegistar = true;
    campos.disabled = true;
    atualizarConta();
    try {
      if (await guardarVenda(centimos, mostrarAvisoConta) === "guardado") {
        limparConta();
        linhas.values().next().value.adicionar.focus();
      }
    } finally {
      aRegistar = false;
      if (sessao === token) {
        campos.disabled = false;
        atualizarConta();
      }
    }
  });
  recarregar.addEventListener("click", () => { if (!aRegistar) carregarPrecos(); });
  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (!sessao || !estadoPrecos || campos.disabled) return;
    const valores = {};
    for (const [id, { entrada }] of linhas) {
      const centimos = lerCentimos(entrada.value);
      if (centimos === null) {
        entrada.setAttribute("aria-invalid", "true");
        entrada.focus();
        mostrarAviso("Introduz um preço em euros com até duas casas decimais. Exemplo: 0,75.");
        return;
      }
      valores[id] = centimos;
    }

    const token = sessao;
    campos.disabled = true;
    atualizarConta();
    mostrarAviso("A guardar preços…");
    try {
      const [registo] = await publicarPrecos(token, valores, estadoPrecos.revisao);
      if (sessao !== token) return;
      if (registo) {
        campos.disabled = false;
        atualizarPrecos(registo);
        mostrarAviso("Preços guardados na caixa e na ementa.");
      } else {
        await carregarPrecos("Os preços foram atualizados entretanto. Confirma os valores atuais antes de voltares a guardar.");
      }
    } catch (erro) {
      if (sessao !== token) return;
      const semAcesso = erro.status === 401 || erro.status === 403;
      mostrarAviso(semAcesso
        ? "Entra novamente na conta de gestão para guardares os preços."
        : "Não foi possível confirmar a gravação. Recarrega os preços antes de tentares novamente.", !semAcesso);
    }
  });
}
