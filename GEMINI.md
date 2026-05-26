# Gemini AI Assistant - Chrome Extension

Este proyecto es una extensión premium de Chrome diseñada para integrar las capacidades de Google Gemini (v1beta) directamente en el flujo de trabajo del navegador, utilizando el Panel Lateral (Side Panel) de Chrome.

## 🚀 Funcionalidades Core
- **Interacción Multimodal**: Soporte para imágenes (vía upload o pegado desde portapapeles) y archivos PDF.
- **Contexto Web Vivo**: Capacidad de leer y analizar el contenido de la pestaña activa del usuario.
- **Traducción Inteligente**: Accesos directos para traducción rápida (EN, ES, PT, Trilogía) optimizados para el modelo Flash Lite.
- **Panel Lateral**: Integración nativa con la Side Panel API de Chrome para una experiencia persistente.

## 🛠️ Stack Tecnológico & Arquitectura
- **Manifest V3**: Cumplimiento con los estándares modernos de extensiones de Chrome.
- **Vanilla JS & CSS**: Sin dependencias de frameworks externos para mantener la extensión ligera y rápida.
- **Comunicación Directa**: Consumo de la API de Gemini desde el cliente (browser-side) usando la API Key del usuario.
- **Persistencia**: Uso de `chrome.storage.local` para historial de chat, llaves API y preferencias de tema.

## 📜 Convenciones de Desarrollo
1. **Seguridad**: NUNCA hardcodear API Keys. La extensión debe solicitarla al usuario y guardarla localmente.
2. **Modelos**: El selector de modelos debe priorizar la familia `gemini-3.1`. Se deben filtrar modelos no aptos para chat (ej. Nano Banana).
3. **Inyección de Scripts**: La lectura de pestañas se realiza vía `chrome.scripting.executeScript` con límites de seguridad en la extracción de texto (50k chars).
4. **UI**: Respetar el sistema de variables CSS para el soporte nativo de temas claro/oscuro.

## ⚠️ Protocolo de Modificación
- Antes de realizar cualquier cambio estructural, se debe presentar un PLAN en este repositorio siguiendo las directivas del agente.
