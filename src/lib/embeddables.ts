// bahk/docs/embeddable-widgets.md. The public /api/v1/churches/ directory
// identifies the Armenian Apostolic Church calendar as church 1.
export const widgetScript = "https://api.fastandpray.app/static/widgets/bahk-widgets.js";
export const widgets = [
  { tag: "bahk-fast-or-feast", name: "Fast or Feast", href: "https://fastandpray.app/" },
  { tag: "bahk-daily-readings", name: "Daily readings", href: "https://fastandpray.app/readings/" },
];

export function embedCode(selection = "both", language = "en", timeZone = "") {
  // Only offer language codes and IANA zone names, never arbitrary HTML.
  const lang = language === "hy" ? "hy" : "en";
  const zone = /^[A-Za-z0-9_+/-]+$/.test(timeZone) ? ` time-zone="${timeZone}"` : "";
  const elements = widgets
    .filter(({ tag }) => selection === "both" || tag === selection)
    .map(({ tag, name, href }) =>
      `<${tag} church-id="1" language="${lang}"${zone}>
  <a href="${href}">${name} at Fast &amp; Pray</a>
</${tag}>`
    );
  return [`<script defer src="${widgetScript}"></script>`, ...elements].join("\n\n");
}
