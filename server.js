const express = require("express");
const cors = require("cors");
const { exec } = require("child_process");
const path = require("path");
const fs = require("fs");

const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static("public"));

// Pasta para downloads temporários
const downloadsDir = path.join(__dirname, "downloads");
if (!fs.existsSync(downloadsDir)) {
  fs.mkdirSync(downloadsDir);
}
app.use("/downloads", express.static(downloadsDir));

// Arquivo de histórico
const historyFile = path.join(__dirname, "history.json");

function loadHistory() {
  try {
    if (fs.existsSync(historyFile)) {
      return JSON.parse(fs.readFileSync(historyFile, "utf8"));
    }
  } catch (e) {}
  return [];
}

function saveHistory(history) {
  fs.writeFileSync(historyFile, JSON.stringify(history, null, 2));
}

function addToHistory(item) {
  const history = loadHistory();
  history.unshift({
    ...item,
    date: new Date().toISOString()
  });
  // Manter apenas os últimos 10
  const trimmed = history.slice(0, 10);
  saveHistory(trimmed);
  return trimmed;
}

// Limpar downloads antigos (mais de 10 minutos)
function cleanOldDownloads() {
  const tenMinutesAgo = Date.now() - 10 * 60 * 1000;
  fs.readdir(downloadsDir, (err, files) => {
    if (err) return;
    files.forEach(file => {
      const filePath = path.join(downloadsDir, file);
      fs.stat(filePath, (err, stats) => {
        if (err) return;
        if (stats.mtimeMs < tenMinutesAgo) {
          fs.unlink(filePath, () => {});
        }
      });
    });
  });
}
setInterval(cleanOldDownloads, 60000);

// Detectar plataforma pela URL
function detectPlatform(url) {
  if (url.includes("instagram.com") || url.includes("instagr.am")) {
    return { name: "Instagram", icon: "instagram" };
  }
  if (url.includes("youtube.com") || url.includes("youtu.be")) {
    return { name: "YouTube", icon: "youtube" };
  }
  if (url.includes("tiktok.com") || url.includes("vm.tiktok.com")) {
    return { name: "TikTok", icon: "tiktok" };
  }
  if (url.includes("twitter.com") || url.includes("x.com")) {
    return { name: "Twitter/X", icon: "twitter" };
  }
  if (url.includes("facebook.com") || url.includes("fb.watch")) {
    return { name: "Facebook", icon: "facebook" };
  }
  return { name: "Video", icon: "video" };
}

// Endpoint para obter info do vídeo
app.post("/info", async (req, res) => {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ error: "URL é obrigatória" });
  }

  const platform = detectPlatform(url);
  const command = `yt-dlp --dump-json "${url}" 2>/dev/null`;

  exec(command, { timeout: 30000 }, (error, stdout, stderr) => {
    if (error) {
      return res.json({
        platform,
        title: "Vídeo disponível para download",
        duration: null,
        thumbnail: null
      });
    }

    try {
      const info = JSON.parse(stdout);
      res.json({
        platform,
        title: info.title || "Vídeo",
        duration: info.duration,
        thumbnail: info.thumbnail,
        uploader: info.uploader
      });
    } catch (e) {
      res.json({
        platform,
        title: "Vídeo disponível para download",
        duration: null,
        thumbnail: null
      });
    }
  });
});

// Endpoint principal de download
app.post("/download", (req, res) => {
  const { url } = req.body;

  if (!url) {
    return res.status(400).json({ error: "URL é obrigatória" });
  }

  const platform = detectPlatform(url);
  const fileId = `video_${Date.now()}`;
  const outputTemplate = path.join(downloadsDir, `${fileId}.%(ext)s`);

  // Comando yt-dlp otimizado para cada plataforma
  const command = `yt-dlp -f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best" --merge-output-format mp4 -o "${outputTemplate}" "${url}" 2>&1`;

  console.log(`[${platform.name}] Iniciando download: ${url}`);

  exec(command, { timeout: 300000 }, (error, stdout, stderr) => {
    if (error) {
      console.error("Erro:", error.message);
      console.error("Output:", stdout);
      return res.status(500).json({
        error: "Falha ao baixar o vídeo. Verifique se a URL é válida e o vídeo é público."
      });
    }

    // Encontrar o arquivo baixado
    fs.readdir(downloadsDir, (err, files) => {
      if (err) {
        return res.status(500).json({ error: "Erro ao processar download" });
      }

      const downloadedFile = files.find(f => f.startsWith(fileId));

      if (!downloadedFile) {
        return res.status(500).json({ error: "Arquivo não encontrado após download" });
      }

      const videoUrl = `/downloads/${downloadedFile}`;
      console.log(`[${platform.name}] Download concluído: ${downloadedFile}`);

      // Salvar no histórico
      addToHistory({
        url: url,
        platform: platform,
        filename: downloadedFile
      });

      res.json({
        success: true,
        videoUrl,
        filename: downloadedFile,
        platform
      });
    });
  });
});

// Endpoint para download direto (streaming)
app.get("/download-file/:filename", (req, res) => {
  const { filename } = req.params;
  const filePath = path.join(downloadsDir, filename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "Arquivo não encontrado" });
  }

  res.download(filePath, filename);
});

// Endpoint para histórico
app.get("/history", (req, res) => {
  const history = loadHistory();
  res.json(history);
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
