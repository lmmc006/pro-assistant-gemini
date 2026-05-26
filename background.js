// Permite que el Panel Lateral se abra al hacer clic en el ícono de la extensión en la barra de Chrome
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));
