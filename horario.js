const fuso = "Europe/Lisbon";
const campos = new Intl.DateTimeFormat("en-GB", {
  timeZone: fuso, year: "numeric", month: "numeric", day: "numeric",
  hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23",
});
const dataLonga = new Intl.DateTimeFormat("pt-PT", {
  timeZone: fuso, weekday: "long", day: "numeric", month: "long",
});

function dataCivil(instante) {
  const partes = campos.formatToParts(instante).filter(({ type }) => type !== "literal");
  return Object.fromEntries(partes.map(({ type, value }) => [type, Number(value)]));
}

function instanteEmLisboa(ano, mes, dia, hora) {
  const civil = Date.UTC(ano, mes - 1, dia, hora);
  const p = dataCivil(civil);
  const desvio = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - civil;
  return civil - desvio;
}

export function horario(agora = Date.now()) {
  const p = dataCivil(agora);
  const diaDaSemana = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  const diasAteQuarta = (3 - diaDaSemana + 7) % 7;
  const dia = p.day + diasAteQuarta;
  let abertura = instanteEmLisboa(p.year, p.month, dia, 13);
  const fecho = instanteEmLisboa(p.year, p.month, dia, 17);
  const aberta = agora >= abertura && agora < fecho;
  if (agora >= fecho) abertura = instanteEmLisboa(p.year, p.month, dia + 7, 13);
  const segundos = Math.max(0, Math.ceil(((aberta ? fecho : abertura) - agora) / 1000));
  const parcelas = [Math.floor(segundos / 86400), Math.floor(segundos / 3600) % 24,
    Math.floor(segundos / 60) % 60, segundos % 60];
  return { aberta, abertura, data: dataLonga.format(abertura), parcelas };
}
