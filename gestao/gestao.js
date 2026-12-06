import {
  euros, iniciarSessao, lerCentimos, ligado, maximoCentimos, obterPermissao,
  obterTotal, publicarTotal, terminarSessao,
} from "../dados.js?v=precos";
import { config } from "../config.js";
import { abrirCaixa, fecharCaixa } from "./caixa.js?v=registar-conta";

const elemento = id => document.getElementById(id);
const login = elemento("login");
const senha = elemento("senha");
const editar = elemento("editar");
const sair = elemento("sair");
const montante = elemento("montante");
const acoesMontante = editar.querySelectorAll("button");
const aviso = elemento("aviso");
const publicado = elemento("publicado");
const mensagensConfirmacao = {
  adicionar: "Venda registada.",
  retirar: "Valor retirado do total.",
  definir: "Total definido.",
};
let sessao;
let revisaoVisivel;

function mostrarAviso(mensagem = "") {
  aviso.hidden = !mensagem;
  aviso.textContent = mensagem;
}

function mostrarTotal(registo) {
  revisaoVisivel = registo.revisao;
  publicado.textContent = registo.centimos === null ? "Por publicar" : euros.format(registo.centimos / 100);
}

function mostrarEditor() {
  login.hidden = true;
  editar.hidden = false;
  sair.hidden = false;
  editar.reset();
  montante.removeAttribute("aria-invalid");
  abrirCaixa(sessao, (centimos, avisar) => aplicarMovimento("adicionar", centimos, avisar));
  montante.focus();
}

function mostrarLogin(manterConta = false) {
  sessao = null;
  login.hidden = false;
  editar.hidden = true;
  sair.hidden = true;
  editar.reset();
  fecharCaixa(manterConta);
}

login.addEventListener("submit", async evento => {
  evento.preventDefault();
  const botao = login.querySelector("button");
  botao.disabled = true;
  mostrarAviso("A verificar o acesso…");
  const palavraPasse = senha.value;
  senha.value = "";
  try {
    const candidato = await iniciarSessao(config.gestorEmail, palavraPasse);
    const gestores = await obterPermissao(candidato.access_token, candidato.user.id);
    if (!gestores.length) {
      await terminarSessao(candidato.access_token).catch(() => {});
      mostrarAviso("Esta conta não tem acesso de gestão.");
      return;
    }
    mostrarTotal(await obterTotal());
    sessao = candidato.access_token;
    mostrarAviso();
    mostrarEditor();
  } catch (erro) {
    mostrarAviso(erro.status === 400 || erro.status === 401
      ? "Confirma a palavra-passe e tenta novamente."
      : "Não foi possível entrar. Verifica a ligação e tenta novamente.");
  } finally {
    botao.disabled = false;
  }
});

montante.addEventListener("input", () => montante.removeAttribute("aria-invalid"));

editar.addEventListener("submit", async evento => {
  evento.preventDefault();
  const acao = evento.submitter?.value;
  if (!sessao || montante.disabled || !Object.hasOwn(mensagensConfirmacao, acao)) return;
  const aDefinir = acao === "definir";
  const centimos = lerCentimos(montante.value);
  if (centimos === null || (!aDefinir && centimos === 0)) {
    montante.setAttribute("aria-invalid", "true");
    mostrarAviso(aDefinir
      ? "Introduz um total em euros com até duas casas decimais. Exemplo: 150,00."
      : "Introduz um valor positivo em euros com até duas casas decimais. Exemplo: 2,50.");
    montante.focus();
    return;
  }
  const resultado = await aplicarMovimento(acao, centimos, mostrarAviso);
  if (resultado === "guardado") editar.reset();
  if (resultado === "limite") montante.setAttribute("aria-invalid", "true");
  if (sessao) montante.focus();
});

async function aplicarMovimento(acao, centimos, avisar) {
  if (!sessao || montante.disabled) {
    avisar("Aguarda pela operação anterior e tenta novamente.");
    return;
  }
  const aDefinir = acao === "definir";
  const aRetirar = acao === "retirar";
  const revisaoAnterior = revisaoVisivel;
  acoesMontante.forEach(botao => { botao.disabled = true; });
  sair.disabled = montante.disabled = true;
  avisar("A atualizar o total…");
  try {
    const atual = await obterTotal();
    mostrarTotal(atual);
    if (aDefinir && atual.revisao !== revisaoAnterior) {
      avisar("O total mudou entretanto. Confirma o valor publicado antes de voltares a definir o total.");
      return;
    }
    const novoTotal = aDefinir ? centimos : (atual.centimos ?? 0) + (aRetirar ? -centimos : centimos);
    if (novoTotal < 0 || novoTotal > maximoCentimos) {
      avisar(novoTotal < 0
        ? "O valor a retirar é superior ao total publicado."
        : "A venda ultrapassa o limite do total publicado.");
      return "limite";
    }
    const [novaLinha] = await publicarTotal(sessao, novoTotal, atual.revisao);
    if (novaLinha) {
      mostrarTotal(novaLinha);
      avisar(mensagensConfirmacao[acao]);
      return "guardado";
    } else {
      mostrarTotal(await obterTotal());
      avisar("O total foi alterado entretanto ou o teu acesso mudou. Confirma o total publicado antes de voltares a tentar.");
    }
  } catch (erro) {
    if (erro.status === 401 || erro.status === 403) {
      mostrarLogin(true);
      mostrarAviso("A sessão terminou. Entra novamente para publicares o total.");
      senha.focus();
    } else {
      const atualizado = await obterTotal().catch(() => null);
      if (atualizado) mostrarTotal(atualizado);
      avisar("Não foi possível confirmar a operação. Confirma o total publicado antes de voltares a tentar.");
    }
  } finally {
    acoesMontante.forEach(botao => { botao.disabled = false; });
    sair.disabled = montante.disabled = false;
  }
}

sair.addEventListener("click", async () => {
  const token = sessao;
  mostrarLogin();
  login.reset();
  mostrarAviso("Sessão terminada.");
  senha.focus();
  await terminarSessao(token).catch(() => {});
});

const instalar = elemento("instalar");
let pedidoInstalacao;
window.addEventListener("beforeinstallprompt", evento => {
  evento.preventDefault();
  pedidoInstalacao = evento;
  instalar.hidden = false;
});
instalar.addEventListener("click", async () => {
  if (!pedidoInstalacao) return;
  const pedido = pedidoInstalacao;
  pedidoInstalacao = null;
  instalar.hidden = true;
  await pedido.prompt();
});
window.addEventListener("appinstalled", () => { instalar.hidden = true; });

if (ligado) {
  if (config.gestorEmail) mostrarLogin();
  else mostrarAviso("Configura a conta de gestão para ativar o acesso.");
  obterTotal().then(registo => {
    if (!sessao) mostrarTotal(registo);
  }).catch(() => {
    if (!sessao) publicado.textContent = "Indisponível";
  });
} else {
  publicado.textContent = "Por publicar";
  mostrarAviso("Liga o projeto Supabase para ativar a gestão.");
}
