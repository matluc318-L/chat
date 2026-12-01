  const log = document.getElementById("log");
  const empty = document.getElementById("empty");
  const form = document.getElementById("form");
  const input = document.getElementById("input");
  const sendBtn = document.getElementById("send");
  const resetBtn = document.getElementById("reset");

  const speakToggle = document.getElementById("speak");
  const speakLabel = document.getElementById("speakLabel");

  let conversationId = null;
  let busy = false;

  /* ---------- Voz: salida (el bot habla) ---------- */
  const canSpeak = "speechSynthesis" in window;
  if (!canSpeak) speakLabel.hidden = true;

  function pickVoice() {
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("es"));
    const prefer = ["es-pe", "es-mx", "es-us", "es-co", "es-es"];
    for (const code of prefer) {
      const v = voices.find((x) => x.lang.toLowerCase().replace("_", "-") === code);
      if (v) return v;
    }
    return voices[0] || null;
  }

  function cleanForSpeech(text) {
    return text
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/[*_#>`~|]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function speak(text) {
    if (!canSpeak) return;
    speechSynthesis.cancel();
    const clean = cleanForSpeech(text);
    if (!clean) return;
    // Se divide en frases: Chrome corta los textos largos de una sola pasada.
    const parts = clean.match(/[^.!?\n]+[.!?]*/g) || [clean];
    const voice = pickVoice();
    for (const part of parts) {
      const u = new SpeechSynthesisUtterance(part.trim());
      u.lang = voice ? voice.lang : "es-PE";
      if (voice) u.voice = voice;
      speechSynthesis.speak(u);
    }
  }

  function stopSpeaking() {
    if (canSpeak) speechSynthesis.cancel();
  }

  if (canSpeak) {
    speechSynthesis.onvoiceschanged = () => {};
    speakToggle.addEventListener("change", () => { if (!speakToggle.checked) stopSpeaking(); });
  }

  function addMessage(text, kind) {
    if (empty.isConnected) empty.remove();
    const el = document.createElement("div");
    el.className = "msg " + kind;
    el.textContent = text;
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function addTyping() {
    if (empty.isConnected) empty.remove();
    const el = document.createElement("div");
    el.className = "msg bot";
    el.innerHTML = '<span class="typing" aria-label="Escribiendo"><i></i><i></i><i></i></span>';
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function autoGrow() {
    input.style.height = "auto";
    input.style.height = Math.min(input.scrollHeight, 160) + "px";
  }

  async function send(text) {
    busy = true;
    sendBtn.disabled = true;
    stopSpeaking();
    addMessage(text, "user");
    const typing = addTyping();

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, conversationId }),
      });
      const data = await res.json().catch(() => ({}));
      typing.remove();

      if (!res.ok) {
        addMessage(data.error || "Ocurrió un error. Intenta de nuevo.", "error");
      } else {
        conversationId = data.conversationId;
        addMessage(data.reply || "(El agente no devolvió texto.)", "bot");
        if (speakToggle.checked && data.reply) speak(data.reply);
      }
    } catch {
      typing.remove();
      addMessage("No hay conexión con el servidor. Revisa que esté en ejecución e intenta de nuevo.", "error");
    } finally {
      busy = false;
      sendBtn.disabled = false;
      input.focus();
    }
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    input.value = "";
    autoGrow();
    send(text);
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });
  input.addEventListener("input", autoGrow);

  resetBtn.addEventListener("click", () => {
    if (busy) return;
    stopSpeaking();
    conversationId = null;
    log.innerHTML = "";
    log.appendChild(empty);
    input.focus();
  });

/* ---------- Preguntas sugeridas ---------- */

log.addEventListener("click", (e) => {

  const button = e.target.closest(".suggestion");

  if (!button || busy) return;

  const question = button
    .querySelector(".suggestion-text")
    .textContent.trim();

  input.value = question;

  autoGrow();

  form.requestSubmit();

});
