document.addEventListener('DOMContentLoaded', () => {
  const settingsBtn = document.getElementById('settings-btn');
  const settingsView = document.getElementById('settings-view');
  const chatView = document.getElementById('chat-view');
  const apiKeyInput = document.getElementById('api-key-input');
  const saveKeyBtn = document.getElementById('save-key-btn');
  const promptInput = document.getElementById('prompt-input');
  const chatHistory = document.getElementById('chat-history');
  const modelSelector = document.getElementById('model-selector');
  const showAllCheckbox = document.getElementById('show-all-models');
  const clearChatBtn = document.getElementById('clear-chat-btn');
  const sidePanelBtn = document.getElementById('open-sidepanel-btn');

  const fileUploadInput = document.getElementById('file-upload');
  const attachBtn = document.getElementById('attach-btn');
  const readPageBtn = document.getElementById('read-page-btn');
  const filePreviewContainer = document.getElementById('file-preview-container');
  const filePreviewName = document.getElementById('file-preview-name');
  const removeFileBtn = document.getElementById('remove-file-btn');
  const themeToggleBtn = document.getElementById('theme-toggle');
  const langBtns = document.querySelectorAll('.lang-btn');

  let currentApiKey = '';
  let allAvailableModels = []; // Almacena cache local de todos los modelos de la API
  let chatHistoryArray = []; 
  let savedModelPref = '';
  let currentAttachment = null;
  let targetLanguage = null;

  // Al abrir, cargar Key y preferencias
  chrome.storage.local.get(['geminiApiKey', 'geminiModelPref', 'showAllModelsPref', 'geminiChatHistory', 'themePref'], (result) => {
    if (result.themePref === 'light') {
      document.body.classList.add('light-theme');
    }
    if (result.showAllModelsPref !== undefined) {
      showAllCheckbox.checked = result.showAllModelsPref;
    }

    // Sanitización preventiva: Si el modelo guardado es el obsoleto, limpiarlo
    if (result.geminiModelPref && result.geminiModelPref.includes('flash-lite-preview')) {
      savedModelPref = '';
      chrome.storage.local.remove('geminiModelPref');
    } else if (result.geminiModelPref) {
      savedModelPref = result.geminiModelPref;
    }

    // Dibujar historial viejo si existe
    if (result.geminiChatHistory && Array.isArray(result.geminiChatHistory)) {
      chatHistoryArray = result.geminiChatHistory;
      chatHistoryArray.forEach(msg => {
        addMessageToUI(msg.text, msg.role, false, false, msg.attachment);
      });
    }

    if (result.geminiApiKey) {
      currentApiKey = result.geminiApiKey;
      apiKeyInput.value = currentApiKey;
      showChat();
      cargarModelos();
    } else {
      showSettings();
    }
  });

  // Checkbox de mostrar todos
  showAllCheckbox.addEventListener('change', () => {
    chrome.storage.local.set({ showAllModelsPref: showAllCheckbox.checked });
    renderizarSelector();
  });

  // Guardar cambio de selección de modelo automáticamente
  modelSelector.addEventListener('change', () => {
    savedModelPref = modelSelector.value;
    chrome.storage.local.set({ geminiModelPref: modelSelector.value });
  });

  // Mostrar/Ocultar Configuración
  settingsBtn.addEventListener('click', () => {
    if (settingsView.classList.contains('hidden')) {
      showSettings();
    } else {
      if (currentApiKey) {
        showChat();
      }
    }
  });

  // Tema
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      document.body.classList.toggle('light-theme');
      const isLight = document.body.classList.contains('light-theme');
      chrome.storage.local.set({ themePref: isLight ? 'light' : 'dark' });
    });
  }

  // Traducción Rápida
  langBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.classList.contains('active-lang')) {
        btn.classList.remove('active-lang');
        targetLanguage = null;
      } else {
        langBtns.forEach(b => b.classList.remove('active-lang'));
        btn.classList.add('active-lang');
        targetLanguage = btn.getAttribute('data-lang');
      }
    });
  });

  // Guardar Llave
  saveKeyBtn.addEventListener('click', () => {
    const key = apiKeyInput.value.trim();
    if (key) {
      chrome.storage.local.set({ geminiApiKey: key }, () => {
        currentApiKey = key;
        showChat();
        cargarModelos();
        saveKeyBtn.textContent = '¡Guardado!';
        setTimeout(() => { saveKeyBtn.textContent = 'Guardar Llave'; }, 2000);
      });
    }
  });

  // Limpiar chat
  if (clearChatBtn) {
    clearChatBtn.addEventListener('click', () => {
      chatHistory.innerHTML = `
        <div class="message ai-msg">
          ¡Hola! Soy Gemini. ¿En qué te puedo ayudar hoy?
        </div>
      `;
      chatHistoryArray = [];
      chrome.storage.local.remove('geminiChatHistory');
    });
  }

  // Panel Lateral
  if (sidePanelBtn) {
    sidePanelBtn.addEventListener('click', async () => {
      try {
        const currentWindow = await chrome.windows.getCurrent();
        await chrome.sidePanel.open({ windowId: currentWindow.id });
        window.close(); // Cerramos el popup flotante
      } catch (error) {
        console.error("Error abriendo panel lateral:", error);
      }
    });
  }

  // --- Lógica Multimodal ---
  if (attachBtn && fileUploadInput) {
    attachBtn.addEventListener('click', () => {
      fileUploadInput.click();
    });

    fileUploadInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (event) => {
        const base64String = event.target.result;
        const base64Data = base64String.split(',')[1];
        
        currentAttachment = {
          data: base64Data,
          mimeType: file.type,
          base64Full: base64String,
          name: file.name
        };
        
        filePreviewName.textContent = file.name;
        filePreviewContainer.classList.remove('hidden');
        if (promptInput) promptInput.focus();
      };
      reader.readAsDataURL(file);
    });

    if (removeFileBtn) {
      removeFileBtn.addEventListener('click', clearAttachment);
    }

    if (readPageBtn) {
      readPageBtn.addEventListener('click', async () => {
        try {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (!tab) throw new Error("No hay pestaña activa");
          
          filePreviewName.textContent = "Obteniendo datos...";
          filePreviewContainer.classList.remove('hidden');

          // Ejecutar script
          const injection = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            function: () => {
               // Extracción de texto. 
               let text = document.body.innerText;
               // Limitar texto si es excesivo (> 50k chars)
               if (text.length > 50000) text = text.substring(0, 50000) + '... [Texto recortado por exceso de memoria]';
               return { title: document.title, text: text };
            }
          });

          const result = injection[0].result;
          
          currentAttachment = {
            isPageContext: true,
            name: result.title,
            text: result.text
          };
          
          filePreviewName.textContent = "🌐 " + result.title;
          if (promptInput) promptInput.focus();
        } catch (err) {
          console.error("Error leyendo tab:", err);
          clearAttachment();
          alert("No se pudo leer la página. (Restricción de Chrome o URL interna vacía).");
        }
      });
    }
  }

  function clearAttachment() {
    currentAttachment = null;
    if (fileUploadInput) fileUploadInput.value = '';
    if (filePreviewContainer) filePreviewContainer.classList.add('hidden');
    if (filePreviewName) filePreviewName.textContent = '';
  }
  // Función para obtener modelos de la API
  async function cargarModelos() {
    try {
      modelSelector.innerHTML = '<option value="">Cargando modelos...</option>';
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${currentApiKey}`);
      const data = await response.json();
      
      if (data.error) {
        modelSelector.innerHTML = '<option value="">Error API</option>';
        return;
      }

      // Guardamos solo los que sirven para texto y no están obsoletos
      allAvailableModels = data.models.filter(m => {
        const canGenerate = m.supportedGenerationMethods && m.supportedGenerationMethods.includes("generateContent");
        const nombreVisible = m.displayName || "";
        const isNanoBanana = nombreVisible.includes('Nano Banana');
        const isImageModel = m.name.includes('image');
        const isDeprecated = m.name.includes('flash-lite-preview');
        
        return canGenerate && !isNanoBanana && !isImageModel && !isDeprecated;
      });
      
      renderizarSelector();
    } catch (error) {
      modelSelector.innerHTML = '<option value="">Error de Red</option>';
      console.error("Error al cargar modelos:", error);
    }
  }

  // Función que llena el `<select>` basada en el checkbox
  function renderizarSelector() {
    modelSelector.innerHTML = ''; // Limpiar opciones actuales
    const showAll = showAllCheckbox.checked;

    const modelosFiltrados = allAvailableModels.filter(modelo => {
      // 1. Si el usuario quiere ver "todos", ya vienen filtrados por capacidad de texto y obsolescencia
      if (showAll) return true; 

      // 2. Filtro estricto normal: Dejar pasar familias estables (1.5 y 3.1)
      return modelo.name.includes('gemini-1.5') || modelo.name.includes('gemini-3.1'); 
    });

    if (modelosFiltrados.length === 0) {
      modelSelector.innerHTML = '<option value="">Sin modelos compatibles</option>';
      return;
    }

    modelosFiltrados.forEach(modelo => {
      const option = document.createElement('option');
      // Quitamos 'models/' del string para usarlo en la URL después
      option.value = modelo.name.replace('models/', '');
      // Usamos el displayName (como "Gemini 3.1 Pro Preview") si lo tiene, sino el nombre técnico
      option.textContent = modelo.displayName || option.value; 
      modelSelector.appendChild(option);
    });

    // 1. Intentar seleccionar el modelo que el usuario guardó previamente
    let optionExists = Array.from(modelSelector.options).some(opt => opt.value === savedModelPref);
    
    if (savedModelPref && optionExists) {
      modelSelector.value = savedModelPref;
    } else {
      // 2. Si no hay nada guardado, buscar un modelo 'pro' por defecto para el chat general
      const proOption = Array.from(modelSelector.options).find(opt => 
        opt.value.toLowerCase().includes('pro')
      );
      
      const flashOption = Array.from(modelSelector.options).find(opt => 
        opt.value.toLowerCase().includes('flash')
      );
      
      const defaultOption = proOption || flashOption;

      if (defaultOption) {
        modelSelector.value = defaultOption.value;
        // Guardarlo para la próxima vez
        chrome.storage.local.set({ geminiModelPref: defaultOption.value });
        savedModelPref = defaultOption.value;
      } else if (modelSelector.options.length > 0) {
        // 3. Fallback: seleccionar el primero de la lista si falla lo anterior
        modelSelector.value = modelSelector.options[0].value;
      }
    }
  }

  // Eventos de envío (Botón removido, usar Enter)
  promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  // Soporte para pegar imágenes (Ctrl+V / Cmd+V)
  promptInput.addEventListener('paste', (e) => {
    const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    for (let index in items) {
      const item = items[index];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        e.preventDefault(); 
        const file = item.getAsFile();
        if (!file) continue;

        const reader = new FileReader();
        reader.onload = (event) => {
          const base64String = event.target.result;
          const base64Data = base64String.split(',')[1];
          const fileName = `imagen_pegada_${Date.now()}.png`;

          currentAttachment = {
            data: base64Data,
            mimeType: file.type || 'image/png',
            base64Full: base64String,
            name: fileName
          };
          
          if (filePreviewName) filePreviewName.textContent = "📋 " + fileName;
          if (filePreviewContainer) filePreviewContainer.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
        break; // Solo tomar la primera imagen pegada
      }
    }
  });

  function showSettings() {
    settingsView.classList.remove('hidden');
    chatView.classList.add('hidden');
  }

  function showChat() {
    if (!currentApiKey) return;
    settingsView.classList.add('hidden');
    chatView.classList.remove('hidden');
    setTimeout(() => promptInput.focus(), 100);
  }

  async function sendMessage() {
    const text = promptInput.value.trim();
    if ((!text && !currentAttachment) || !currentApiKey) return;

    const modeloSeleccionado = modelSelector.value;
    if (!modeloSeleccionado && !targetLanguage) {
      addMessageToUI('⚠️ Por favor espera a que cargue la lista de modelos.', 'ai-msg', false, false);
      return;
    }

    // Traduccion Inteligente (Overriding)
    let finalModel = modeloSeleccionado;
    let finalLabel = modelSelector.options[modelSelector.selectedIndex]?.text || modeloSeleccionado;
    let textToSend = text;

    // Bloqueo de seguridad: Si el modelo seleccionado es el obsoleto (caso extremo de caché), forzar fallback
    if (finalModel.includes('flash-lite-preview')) {
      finalModel = 'gemini-1.5-flash';
      finalLabel = 'Gemini 1.5 Flash (Auto-Fallback)';
    }
    
    if (targetLanguage) {
      // Buscar dinámicamente un modelo 'flash' entre los disponibles
      // Prioridad: 3.1 Flash -> 1.5 Flash -> Cualquier Flash
      const flashModelObj = allAvailableModels.find(m => m.name.includes('gemini-3.1') && m.name.toLowerCase().includes('flash'))
                         || allAvailableModels.find(m => m.name.includes('gemini-1.5') && m.name.toLowerCase().includes('flash'))
                         || allAvailableModels.find(m => m.name.toLowerCase().includes('flash'));
      
      if (flashModelObj) {
        finalModel = flashModelObj.name.replace('models/', '');
        finalLabel = flashModelObj.displayName || finalModel;
      }
      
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

    // 1. Mapear el historial para la API
    // Filtramos los mensajes de error guardados previamente para no confundir a la IA
    const apiContents = chatHistoryArray
      .filter(msg => !msg.text.includes('❌') && !msg.text.includes('⚠️'))
      .map(msg => {
        const parts = [];
        if (msg.text) parts.push({ text: msg.text });
        
        if (msg.attachment) {
          if (msg.attachment.isPageContext) {
            parts.push({ text: `\n\n--- CONTEXTO DE LA PÁGINA (${msg.attachment.name}) ---\n${msg.attachment.text}\n--- FIN DEL CONTEXTO ---\n` });
          } else if (msg.attachment.data) {
            parts.push({
              inlineData: {
                data: msg.attachment.data,
                mimeType: msg.attachment.mimeType
              }
            });
          }
        }
        return {
          role: msg.role === 'user-msg' ? 'user' : 'model',
          parts: parts
        };
      });

    // Agregar el mensaje nuevo del usuario
    const userParts = [];
    if (textToSend) userParts.push({ text: textToSend });
    
    let attachedToSave = null;
    if (currentAttachment) {
      if (currentAttachment.isPageContext) {
        userParts.push({ text: `\n\n--- CONTEXTO DE LA PÁGINA (${currentAttachment.name}) ---\n${currentAttachment.text}\n--- FIN DEL CONTEXTO ---\n` });
      } else {
        userParts.push({
          inlineData: {
            data: currentAttachment.data,
            mimeType: currentAttachment.mimeType
          }
        });
      }
      attachedToSave = currentAttachment;
      clearAttachment();
    }

    // Prevención por si el usuario envia mensaje vacío sin adjunto
    if (userParts.length === 0) return;

    apiContents.push({
      role: 'user',
      parts: userParts
    });

    // 2. Dibujar y guardar visualmente
    addMessageToUI(text, 'user-msg', false, true, attachedToSave);
    promptInput.value = '';

    const loadingId = addMessageToUI(`Pensando (${finalLabel})...`, 'ai-msg', true, false);

    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${finalModel}:generateContent?key=${currentApiKey}`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: apiContents
        })
      });

      const data = await response.json();
      removeMessageFromUI(loadingId);

      if (data.error) {
        addMessageToUI(`❌ Error de la API (${finalModel}): ${data.error.message}`, 'ai-msg', false, false);
      } else {
        const reply = data.candidates[0].content.parts[0].text;
        addMessageToUI(reply, 'ai-msg');
      }

      // Auto-Reset Traducción
      if (targetLanguage) {
        targetLanguage = null;
        langBtns.forEach(b => b.classList.remove('active-lang'));
      }
    } catch (error) {
      removeMessageFromUI(loadingId);
      addMessageToUI(`⚠️ Error de conexión: ${error.message}`, 'ai-msg', false, false);
    }
  }

  function addMessageToUI(text, className, isLoading = false, saveToStorage = true, attachment = null) {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${className}`;
    if (isLoading) msgDiv.classList.add('loading-msg');
    
    let formattedText = text || '';
    
    formattedText = formattedText
      .replace(/```([\s\S]*?)```/g, '<pre><code>$1</code></pre>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\n/g, '<br>');

    const urlRegex = /(https?:\/\/[^\s<]+)/g;
    if(formattedText && !text.includes('```')) {
        formattedText = formattedText.replace(urlRegex, function(url) {
            return '<a href="' + url + '" target="_blank" style="color: #60a5fa; text-decoration: underline;">' + url + '</a>';
        });
    }

    let attachmentHtml = '';
    if (attachment) {
      if (attachment.isPageContext) {
        attachmentHtml = `<div style="background: rgba(0,0,0,0.2); border-left: 3px solid #60a5fa; padding: 8px; border-radius: 4px; margin-bottom: 8px; font-size: 0.8rem; display: flex; align-items: center; gap: 6px;">🌐 Contexto: ${attachment.name}</div>`;
      } else if (attachment.base64Full) {
        if (attachment.mimeType.startsWith('image/')) {
          attachmentHtml = `<img src="${attachment.base64Full}" alt="adjunto" style="max-width: 100%; border-radius: 8px; margin-bottom: 8px;">`;
        } else if (attachment.mimeType === 'application/pdf') {
          attachmentHtml = `<div style="background: rgba(0,0,0,0.2); padding: 8px; border-radius: 6px; margin-bottom: 8px; font-size: 0.8rem; display: flex; align-items: center; gap: 6px;">📄 ${attachment.name}</div>`;
        }
      }
    }

    msgDiv.innerHTML = attachmentHtml + formattedText;

    const id = 'msg-' + Date.now();
    msgDiv.id = id;
    
    chatHistory.appendChild(msgDiv);
    chatHistory.scrollTop = chatHistory.scrollHeight;

    // Guardar en Storage permanente sólo si no es Loading
    if (saveToStorage && !isLoading) {
      chatHistoryArray.push({ text: text, role: className, attachment: attachment });
      chrome.storage.local.set({ geminiChatHistory: chatHistoryArray });
    }
    
    return id;
  }

  function removeMessageFromUI(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
  }
});
