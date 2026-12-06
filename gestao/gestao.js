import {
  euros, iniciarSessao, lerCentimos, ligado, obterPermissao,
  obterTotal, publicarTotal, terminarSessao,
} from "../dados.js";
import { config } from "../config.js";

const elemento = id => document.getElementById(id);
const login = elemento("login");
const senha = elemento("senha");
const editar = elemento("editar");
const sair = elemento("sair");
const montante = elemento("montante");
const aviso = elemento("aviso");
const publicado = elemento("publicado");
let sessao;
let total;

function mostrarAviso(mensagem = "") {
  aviso.hidden = !mensagem;
  aviso.textContent = mensagem;
}

function mostrarTotal(registo) {
  total = registo;
  publicado.textContent = registo.centimos === null ? "Por publicar" : euros.format(registo.centimos / 100);
}

function mostrarEditor() {
  login.hidden = true;
  editar.hidden = false;
  sair.hidden = false;
  montante.value = total.centimos === null ? "" : (total.centimos / 100).toFixed(2).replace(".", ",");
  montante.removeAttribute("aria-invalid");
  montante.focus();
}

function mostrarLogin() {
  sessao = null;
  login.hidden = false;
  editar.hidden = true;
  sair.hidden = true;
  editar.reset();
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
  if (!sessao) return;
  const centimos = lerCentimos(montante.value);
  if (centimos === null) {
    montante.setAttribute("aria-invalid", "true");
    mostrarAviso("Introduz um valor em euros com até duas casas decimais. Exemplo: 145,50.");
    montante.focus();
    return;
  }
  const botao = editar.querySelector("button");
  botao.disabled = sair.disabled = montante.disabled = true;
  mostrarAviso("A publicar…");
  try {
    const [novaLinha] = await publicarTotal(sessao, centimos, total.revisao);
    if (novaLinha) {
      mostrarTotal(novaLinha);
      mostrarAviso("Total publicado no site.");
    } else {
      mostrarTotal(await obterTotal());
      mostrarAviso("O total foi alterado entretanto ou o teu acesso mudou. Confirma o total publicado antes de voltares a tentar.");
    }
  } catch (erro) {
    if (erro.status === 401 || erro.status === 403) {
      mostrarLogin();
      mostrarAviso("A sessão terminou. Entra novamente para publicares o total.");
    } else {
      mostrarAviso("Não foi possível confirmar a publicação. Verifica a ligação e tenta novamente.");
    }
  } finally {
    botao.disabled = sair.disabled = montante.disabled = false;
  }
});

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
