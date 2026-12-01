import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AIProjectClient } from "@azure/ai-projects";
import { DefaultAzureCredential } from "@azure/identity";

const { FOUNDRY_PROJECT_ENDPOINT, AGENT_NAME, PORT = 3000 } = process.env;

if (!FOUNDRY_PROJECT_ENDPOINT || !AGENT_NAME) {
  console.error("Faltan FOUNDRY_PROJECT_ENDPOINT o AGENT_NAME en el archivo .env");
  process.exit(1);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_MESSAGE_LENGTH = 4000;

// Las credenciales viven solo en el servidor (Entra ID), nunca en el navegador.
const project = new AIProjectClient(FOUNDRY_PROJECT_ENDPOINT, new DefaultAzureCredential());
const openAI = await project.getOpenAIClient();

const app = express();
app.use(express.json({ limit: "64kb" }));
app.use(express.static(path.join(__dirname, "public")));

app.post("/api/chat", async (req, res) => {
  try {
    const message = typeof req.body?.message === "string" ? req.body.message.trim() : "";
    let conversationId = typeof req.body?.conversationId === "string" ? req.body.conversationId : null;

    if (!message) {
      return res.status(400).json({ error: "El mensaje está vacío." });
    }
    if (message.length > MAX_MESSAGE_LENGTH) {
      return res.status(400).json({ error: `El mensaje supera los ${MAX_MESSAGE_LENGTH} caracteres.` });
    }

    // Una conversación de Foundry guarda el historial, así el agente recuerda el contexto.
    if (!conversationId) {
      const conversation = await openAI.conversations.create({});
      conversationId = conversation.id;
    }

    const response = await openAI.responses.create(
      { conversation: conversationId, input: message },
      { body: { agent_reference: { name: AGENT_NAME, type: "agent_reference" } } }
    );

    res.json({ reply: response.output_text ?? "", conversationId });
  } catch (err) {
    console.error("Error al consultar el agente:", err);
    res.status(502).json({
      error: "No se pudo obtener respuesta del agente. Revisa la consola del servidor para ver el detalle.",
    });
  }
});

app.listen(PORT, () => {
  console.log(`Chat disponible en http://localhost:${PORT}`);
});
