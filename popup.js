const API_URL = "https://openrouter.ai/api/v1/chat/completions";

const SYSTEM_PROMPT = "You are a helpful, intelligent, and highly capable AI assistant. Provide complete, detailed, and comprehensive answers based on whatever the user requests. Adjust the length of your response to match what the user is asking for. IMPORTANT: If the user speaks or asks in Hindi, reply entirely in Hindi (Devanagari script). If they speak in Hinglish, reply in Hinglish. If they speak in English, reply in English. Format your responses nicely with line breaks if needed.";

const chatContainer = document.getElementById('chat-container');
const speakBtn = document.getElementById('speak-btn');
const statusEl = document.getElementById('status');
const welcomeMsg = document.getElementById('welcome-msg');

const settingsModal = document.getElementById('settings-modal');
const settingsBtn = document.getElementById('settings-btn');
const closeSettingsBtn = document.getElementById('close-settings');
const saveSettingsBtn = document.getElementById('save-settings');
const apiKeyInput = document.getElementById('api-key');
const modelSelect = document.getElementById('model-select');
const langSelect = document.getElementById('lang-select');

let conversationHistory = [{ role: "system", content: SYSTEM_PROMPT }];
let activeUserMessageDiv = null;
let apiKey = localStorage.getItem('or_api_key') || "";
let selectedModel = localStorage.getItem('or_model') || "openai/gpt-4o-mini";
let selectedLang = localStorage.getItem('or_lang') || "hi-IN";

let recognition = null;
let isListening = false;
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (apiKey) {
    welcomeMsg.textContent = "Ready! Tap mic, speak your full command, then tap 'Done'.\nCommands:\n• 'चैट क्लियर करो'\n• 'टाइम क्या है'\n• 'सेटिंग्स खोलो'";
} else {
    settingsModal.classList.add('active');
}

settingsBtn.addEventListener('click', () => {
    apiKeyInput.value = apiKey;
    modelSelect.value = selectedModel;
    langSelect.value = selectedLang;
    settingsModal.classList.add('active');
});

closeSettingsBtn.addEventListener('click', () => {
    settingsModal.classList.remove('active');
});

saveSettingsBtn.addEventListener('click', () => {
    const newKey = apiKeyInput.value.trim();
    
    if (!newKey) {
        alert("API Key is required!");
        return;
    }

    apiKey = newKey;
    selectedModel = modelSelect.value;
    selectedLang = langSelect.value;
    
    localStorage.setItem('or_api_key', apiKey);
    localStorage.setItem('or_model', selectedModel);
    localStorage.setItem('or_lang', selectedLang);
    
    initSpeechRecognition();

    settingsModal.classList.remove('active');
    welcomeMsg.textContent = `Setup complete. Language: ${selectedLang}. You can speak now.`;
});

function analyzeIntent(text) {
    const lowerText = text.toLowerCase().trim();
    
    const hasClearWord = /clear|delete|erase|reset|saaf|hatao|mita|साफ़|साफ|हटाओ|मिटा|डिलीट|क्लियर/i.test(lowerText);
    const hasChatWord = /chat|history|message|baat|sab|चैट|हिस्ट्री|मैसेज|संदेश|सब/i.test(lowerText);
    
    if ((hasClearWord && hasChatWord) || lowerText.includes('shuru se') || lowerText.includes('शुरू से')) {
        return { action: 'clear_chat' };
    }
    
    const hasSettingWord = /setting|option|config|सेटिंग|विकल्प/i.test(lowerText);
    const hasOpenWord = /open|show|kholo|dikhao|kholna|खोलो|दिखाओ|खोलना/i.test(lowerText);

    if ((hasSettingWord && hasOpenWord) || lowerText === "settings" || lowerText === "सेटिंग्स") {
        return { action: 'open_settings' };
    }

    const hasTimeWord = /time|baj|baje|samay|टाइम|बज|बजे|समय/i.test(lowerText);
    const hasQueryWord = /what|kya|kitne|tell|क्या|कितने|बताओ/i.test(lowerText);

    if (hasTimeWord && hasQueryWord && lowerText.length < 35) { 
        return { action: 'get_time' };
    }

    return { action: 'ai_chat' };
}

async function handleNLU(userText) {
    setStatus('Analyzing...', 'status-nlu');
    speakBtn.disabled = true;
    speakBtn.innerHTML = 'Processing...';

    const intent = analyzeIntent(userText);

    setTimeout(() => {
        switch (intent.action) {
            case 'clear_chat':
                chatContainer.innerHTML = '';
                conversationHistory = [{ role: "system", content: SYSTEM_PROMPT }];
                createMessageElement('system', 'Chat history cleared / चैट साफ़ हो गया।');
                resetUI();
                break;
            
            case 'open_settings':
                apiKeyInput.value = apiKey;
                modelSelect.value = selectedModel;
                langSelect.value = selectedLang;
                settingsModal.classList.add('active');
                createMessageElement('system', 'Opening settings / सेटिंग्स खुल रही है।');
                resetUI();
                break;

            case 'get_time':
                const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                createMessageElement('ai', `The current time is / अभी समय है: ${time}`);
                resetUI();
                break;

            case 'ai_chat':
            default:
                processAIResponse(userText);
                break;
        }
    }, 300);
}

function initSpeechRecognition() {
    if (!SpeechRecognition) {
        showError("Voice input not supported in this browser.");
        speakBtn.disabled = true;
        statusEl.innerText = "Browser Unsupported";
        return;
    }

    recognition = new SpeechRecognition();
    recognition.continuous = true; 
    recognition.interimResults = true;
    recognition.lang = selectedLang;

    let finalTranscript = '';

    recognition.onstart = () => {
        if (!apiKey) {
            recognition.stop();
            settingsModal.classList.add('active');
            alert("Please set your API key first.");
            return;
        }
        isListening = true;
        finalTranscript = '';
        setStatus('Listening... (Tap Done)', 'status-listening');
        
        speakBtn.innerHTML = '⏹️ Done';
        speakBtn.classList.add('recording');
        speakBtn.disabled = false; 
        
        activeUserMessageDiv = createMessageElement('user', '');
    };

    recognition.onresult = (event) => {
        let interimTranscript = '';
        finalTranscript = ''; 
        for (let i = 0; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
                finalTranscript += event.results[i][0].transcript;
            } else {
                interimTranscript += event.results[i][0].transcript;
            }
        }
        
        if (activeUserMessageDiv) {
            activeUserMessageDiv.innerHTML = formatText(finalTranscript) + 
                `<span class="interim-text">${formatText(interimTranscript)}</span>`;
            scrollToBottom();
        }
    };

    recognition.onerror = (event) => {
        if (event.error === 'aborted' && !apiKey) return;
        
        if (event.error === 'not-allowed') {
            showError("Microphone permission denied.");
        } else if (event.error !== 'no-speech') {
            showError(`Mic error: ${event.error}`);
        }
        
        if (event.error !== 'no-speech') {
            resetUI();
            if (activeUserMessageDiv && !finalTranscript) {
                activeUserMessageDiv.parentElement.remove();
                activeUserMessageDiv = null;
            }
        }
    };

    recognition.onend = () => {
        isListening = false;
        speakBtn.classList.remove('recording');
        speakBtn.disabled = true; 
        speakBtn.innerHTML = 'Processing...';
        
        if (!apiKey) { resetUI(); return; }
        
        if (activeUserMessageDiv) {
            activeUserMessageDiv.innerHTML = formatText(finalTranscript);
        }

        if (finalTranscript.trim().length > 0) {
            handleNLU(finalTranscript.trim());
        } else {
            if (activeUserMessageDiv) activeUserMessageDiv.parentElement.remove();
            resetUI();
        }
    };
}

initSpeechRecognition();

speakBtn.addEventListener('click', (e) => {
    e.preventDefault();
    if (!recognition) return;

    if (isListening) {
        recognition.stop(); 
    } else {
        try {
            recognition.lang = selectedLang;
            recognition.start();
        } catch (err) {
            console.error("Start error", err);
        }
    }
});

async function processAIResponse(userText) {
    setStatus('Thinking...', 'status-processing');
    conversationHistory.push({ role: "user", content: userText });

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
                'HTTP-Referer': 'https://chrome-extension-ai-chat.local',
                'X-Title': 'Chrome Extension Voice AI Chat'
            },
            body: JSON.stringify({
                model: selectedModel,
                messages: conversationHistory
            })
        });

        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }

        const data = await response.json();
        
        if (!data.choices || data.choices.length === 0) throw new Error("Invalid response");

        const aiResponseText = data.choices[0].message.content;
        
        conversationHistory.push({ role: "assistant", content: aiResponseText });
        createMessageElement('ai', aiResponseText);

    } catch (error) {
        console.error(error);
        showError("Failed to get response. Check network/API key.");
        conversationHistory.pop(); 
    } finally {
        resetUI();
    }
}

function createMessageElement(role, text) {
    const wrapper = document.createElement('div');
    wrapper.className = `message-wrapper ${role}`;
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${role}`;
    msgDiv.textContent = text;
    wrapper.appendChild(msgDiv);
    chatContainer.appendChild(wrapper);
    scrollToBottom();
    return msgDiv;
}

function showError(msg) {
    createMessageElement('error', msg);
}

function setStatus(text, className = '') {
    statusEl.textContent = text;
    statusEl.className = className;
}

function resetUI() {
    isListening = false;
    setStatus('Idle');
    speakBtn.disabled = false;
    speakBtn.classList.remove('recording');
    speakBtn.innerHTML = '🎤 Speak';
    activeUserMessageDiv = null;
}

function scrollToBottom() {
    setTimeout(() => {
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }, 50);
}

function formatText(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
