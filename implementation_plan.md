# Mejora de Usabilidad: Traducciones Rápidas de Pestañas/Adjuntos

Este plan detalla las modificaciones a realizar en `popup.js` para permitir envíos vacíos (sin texto escrito por el usuario) cuando existen adjuntos o contexto de pestaña, además de volver la lógica de la traducción más inteligente para tomar en cuenta estos adjuntos.

## Impacto
*   **Archivos Modificados**: `/Users/ludmorales/GIT/extension/popup.js`
*   **Resultados Esperados**:
    *   Presionar 'Enter' con la caja de texto vacía ahora funcionará si el usuario agregó un archivo o le dio click a "Leer Pestaña".
    *   El motor de traducción detectará si el usuario escribió texto o no, y si hay un adjunto/página. Construirá un "prompt" específico e inteligente para la LLM en ambos casos.
    *   La respuesta visual mostrará el adjunto con un "Pensando (Gemini 3.1 Flash Lite Preview)...", sin lanzar errores de validación.

## User Review Required

> [!IMPORTANT]
> El plan cambia la validación base del chat, un punto crítico para evitar envíos vacíos no intencionales. La nueva condición será explícita: "Si no hay texto pero SÍ un adjunto, permítelo."
>
> ¿Estás de acuerdo con inyectar el texto `"Traduce profesionalmente el texto adjunto/leído"` en lugar del texto escrito por el usuario, y seguir adjuntando el context debajo?

## Proposed Changes

---

### popup.js

Se modificará la función `sendMessage()` en dos partes fundamentales:

#### [MODIFY] popup.js
1.  **Línea ~357: Validación de envío**
```javascript
  async function sendMessage() {
    const text = promptInput.value.trim();
    // NUEVA VALIDACIÓN: Si no hay texto y no hay adjunto, entonces retorna.
    if ((!text && !currentAttachment) || !currentApiKey) return;
```

2.  **Línea ~368: Lógica Inteligente de Traducción**
```javascript
    // Traduccion Inteligente (Overriding)
    let finalModel = modeloSeleccionado;
    let textToSend = text;
    
    if (targetLanguage) {
      // Buscar dinámicamente un modelo 'flash'
      const flashModelObj = allAvailableModels.find(m => m.name.includes('gemini-3.1') && m.name.toLowerCase().includes('flash')) 
                         || allAvailableModels.find(m => m.name.toLowerCase().includes('flash'));
      
      finalModel = flashModelObj ? flashModelObj.name.replace('models/', '') : modeloSeleccionado;
      
      let basePrompt = '';
      if (!text && currentAttachment) {
        basePrompt = `Traduce profesionalmente el texto adjunto/leído`;
      } else if (text && currentAttachment) {
        basePrompt = `Traduce profesionalmente el texto adjunto. Toma en cuenta esta instrucción del usuario: "${text}"`;
      } else {
        basePrompt = `Traduce profesionalmente el siguiente texto:\n\n"${text}"`;
      }

      if (targetLanguage === 'Trilogía') {
        textToSend = `${basePrompt} al Inglés (🇺🇸), Español (🇪🇸) y Portugués (🇧🇷). Devuelve 3 párrafos claramente etiquetados con la bandera de cada idioma respectivo. Detecta el idioma original automáticamente y omítelo si está entre los que te pido.`;
      } else {
        textToSend = `${basePrompt} al ${targetLanguage}. Detecta el idioma original automáticamente.`;
      }
    }
```

## Sintaxis
*   Se reordenarán las plantillas de string con `basePrompt` y un sufijo de `targetLanguage` para que el código quede más modular y legible.
*   En javascript se asegura de manejar `!text` sin variables `null` interrumpiendo la ejecución.

## Pruebas (Verification Plan)
1.  Apretar el botón "Leer Pestaña" con tu pestaña actual e inmediatamente darle "Enter". Debería mandar el request con éxito.
2.  Leer Pestaña, apretar "PT", y apretar "Enter". Debería traducir la pestaña entera sin haber escrito texto en la caja.
3.  Intentar apretar "Enter" sin adjuntos y sin texto. No debería enviar nada (se respeta la validación clásica protectora).
